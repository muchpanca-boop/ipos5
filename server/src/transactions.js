
import { randomBytes } from 'node:crypto';

export function registerTransactionRoutes(app, pool, asyncRoute) {

  // RIWAYAT TRANSAKSI PENJUALAN
  app.get('/api/sales', asyncRoute(async (req, res) => {
    const result = await pool.query(`
      SELECT s.*, c.name AS customer, w.name AS warehouse
      FROM sales s
      LEFT JOIN customers c ON c.id = s.customer_id
      JOIN warehouses w ON w.id = s.warehouse_id
      ORDER BY s.id DESC
      LIMIT 300
    `);

    res.json(result.rows);
  }));

  // DETAIL BARANG DALAM TRANSAKSI
  app.get('/api/ledger/sales/:id', asyncRoute(async (req, res) => {
    const result = await pool.query(`
      SELECT si.*, p.name AS sku_name
      FROM sale_items si
      JOIN products p ON p.id = si.product_id
      WHERE si.sale_id = $1
    `, [req.params.id]);

    res.json(result.rows);
  }));

  // MEMBUAT TRANSAKSI PENJUALAN
  app.post('/api/sales', asyncRoute(async (req, res) => {
    const {
      customer_id,
      warehouse_id,
      discount = 0,
      tax = 0,
      paid,
      payment_method = 'Tunai',
      items = []
    } = req.body;

    if (!warehouse_id || !items.length) {
      return res.status(400).json({
        error: 'Gudang dan minimal satu barang wajib diisi'
      });
    }

    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      const discountValue = Number(discount);
      const taxValue = Number(tax);

      if (
        !Number.isFinite(discountValue) ||
        !Number.isFinite(taxValue) ||
        discountValue < 0 ||
        taxValue < 0
      ) {
        throw Error('Diskon atau pajak tidak valid');
      }

      let subtotal = 0;
      const clean = [];

      for (const item of items) {
        const productId = Number(item.product_id);
        const qty = Number(item.qty);

        if (
          !Number.isInteger(productId) ||
          productId <= 0 ||
          !(qty > 0) ||
          !Number.isFinite(qty)
        ) {
          throw Error('Produk atau jumlah barang tidak valid');
        }

        const productResult = await client.query(
          'SELECT * FROM products WHERE id=$1 AND active=true FOR UPDATE',
          [productId]
        );

        const product = productResult.rows[0];

        if (!product) {
          throw Error('Produk tidak ditemukan atau tidak aktif');
        }

        const balanceResult = await client.query(
          `SELECT qty FROM stock_balances
           WHERE product_id=$1 AND warehouse_id=$2 FOR UPDATE`,
          [product.id, warehouse_id]
        );

        const stock = Number(balanceResult.rows[0]?.qty || 0);

        const previousQty = clean
          .filter(x => x.p.id === product.id)
          .reduce((sum, x) => sum + x.qty, 0);

        if (stock < previousQty + qty) {
          throw Error(
            `Stok ${product.name} tidak mencukupi (tersedia ${stock})`
          );
        }

        const price = Number(item.price ?? product.selling_price);

        if (!Number.isFinite(price) || price < 0) {
          throw Error('Harga jual tidak valid');
        }

        const line = qty * price;
        subtotal += line;

        clean.push({
          p: product,
          qty,
          price,
          line
        });
      }

      subtotal = Math.round(subtotal * 100) / 100;

      if (discountValue > subtotal) {
        throw Error('Diskon tidak boleh melebihi subtotal');
      }

      const total = Math.round(
        (subtotal - discountValue + taxValue) * 100
      ) / 100;

      const paidAmount = Number(paid ?? total);

      if (!Number.isFinite(paidAmount) || paidAmount < total) {
        throw Error('Pembayaran kurang dari total transaksi');
      }

      const invoice = 'JL-' + Date.now();

      const saleResult = await client.query(`
        INSERT INTO sales
        (invoice_no, customer_id, warehouse_id, subtotal,
         discount, tax, total, paid, change_amount, payment_method)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
        RETURNING *
      `, [
        invoice,
        customer_id || null,
        warehouse_id,
        subtotal,
        discountValue,
        taxValue,
        total,
        paidAmount,
        paidAmount - total,
        payment_method
      ]);

      const sale = saleResult.rows[0];

      for (const item of clean) {
        await client.query(`
          INSERT INTO sale_items
          (sale_id, product_id, qty, price, line_total)
          VALUES ($1,$2,$3,$4,$5)
        `, [
          sale.id,
          item.p.id,
          item.qty,
          item.price,
          item.line
        ]);

        await client.query(`
          UPDATE stock_balances
          SET qty = qty - $1
          WHERE product_id=$2 AND warehouse_id=$3
        `, [
          item.qty,
          item.p.id,
          warehouse_id
        ]);

        await client.query(`
          INSERT INTO stock_movements
          (product_id, warehouse_id, movement_type,
           reference_no, qty, note)
          VALUES ($1,$2,'Penjualan',$3,$4,'Transaksi kasir')
        `, [
          item.p.id,
          warehouse_id,
          invoice,
          -item.qty
        ]);
      }

      // CATAT KAS MASUK SEBESAR TAGIHAN, BUKAN UANG SEBELUM KEMBALIAN
      if (total > 0) {
        await client.query(`
          INSERT INTO cash_entries
          (entry_type, category, description, amount)
          VALUES ('Masuk','Penjualan',$1,$2)
        `, [
          `Pembayaran transaksi ${invoice}`,
          total
        ]);

        // TENTUKAN AKUN KAS ATAU BANK
        const method = String(payment_method).toLowerCase().trim();

        const cashAccountCode =
          ['tunai', 'cash'].includes(method)
            ? '1101'
            : '1102';

        // AMBIL AKUN YANG DIPERLUKAN
        const accountResult = await client.query(`
          SELECT id, code, name
          FROM accounts
          WHERE code = ANY($1::varchar[])
            AND is_active = TRUE
        `, [[
          cashAccountCode,
          '4101',
          '4102',
          '2102'
        ]]);

        const accountMap = {};

        for (const account of accountResult.rows) {
          accountMap[account.code] = account;
        }

        const requiredAccounts = [
          cashAccountCode,
          '4101',
          ...(discountValue > 0 ? ['4102'] : []),
          ...(taxValue > 0 ? ['2102'] : [])
        ];

        for (const code of requiredAccounts) {
          if (!accountMap[code]) {
            throw Error(
              `Akun ${code} tidak ditemukan atau tidak aktif. Periksa Daftar Akun.`
            );
          }
        }

        // BUAT JURNAL PENJUALAN OTOMATIS
        const journalNo =
          'JU-' + Date.now() + '-' +
          randomBytes(2).toString('hex').toUpperCase();

        const journalResult = await client.query(`
          INSERT INTO journal_entries
          (journal_no, journal_date, description,
           reference_type, reference_id, status)
          VALUES ($1, CURRENT_DATE, $2, 'Penjualan', $3, 'posted')
          RETURNING id
        `, [
          journalNo,
          `Penjualan ${invoice}`,
          sale.id
        ]);

        const journalId = journalResult.rows[0].id;

        // DEBIT KAS / BANK
        await client.query(`
          INSERT INTO journal_details
          (journal_id, account_id, description, debit, credit)
          VALUES ($1,$2,$3,$4,0)
        `, [
          journalId,
          accountMap[cashAccountCode].id,
          `Penerimaan penjualan ${invoice}`,
          total
        ]);

        // KREDIT PENJUALAN
        if (subtotal > 0) {
          await client.query(`
            INSERT INTO journal_details
            (journal_id, account_id, description, debit, credit)
            VALUES ($1,$2,$3,0,$4)
          `, [
            journalId,
            accountMap['4101'].id,
            `Pendapatan penjualan ${invoice}`,
            subtotal
          ]);
        }

        // DEBIT POTONGAN PENJUALAN
        if (discountValue > 0) {
          await client.query(`
            INSERT INTO journal_details
            (journal_id, account_id, description, debit, credit)
            VALUES ($1,$2,$3,$4,0)
          `, [
            journalId,
            accountMap['4102'].id,
            `Diskon penjualan ${invoice}`,
            discountValue
          ]);
        }

        // KREDIT UTANG PAJAK
        if (taxValue > 0) {
          await client.query(`
            INSERT INTO journal_details
            (journal_id, account_id, description, debit, credit)
            VALUES ($1,$2,$3,0,$4)
          `, [
            journalId,
            accountMap['2102'].id,
            `Pajak penjualan ${invoice}`,
            taxValue
          ]);
        }
      }

      await client.query('COMMIT');

      res.status(201).json({
        ...sale,
        items: clean.map(item => ({
          name: item.p.name,
          qty: item.qty,
          price: item.price,
          line_total: item.line
        }))
      });

    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }));
}
