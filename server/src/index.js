import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import pg from 'pg';
import dotenv from 'dotenv';
import { randomBytes } from 'node:crypto';
import { registerTransactionRoutes } from './transactions.js';
import { registerCashRoutes } from './cash.js';
import { registerAuthRoutes } from './auth.js';
import { registerAccountingRoutes } from './accounting.js';
dotenv.config();
const { Pool } = pg;
const databaseUrl = process.env.DATABASE_URL || 'postgres://ipos:ipos_local_change_me@localhost:5432/iposdb';
const pool = new Pool({ connectionString: databaseUrl, ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : undefined, max: 5, idleTimeoutMillis: 30000, connectionTimeoutMillis: 10000 });
const app = express();
const asyncRoute = fn => (req,res,next)=>Promise.resolve(fn(req,res,next)).catch(next);
app.use(helmet());
const allowedOrigins = (process.env.CLIENT_ORIGIN || 'http://localhost:5173').split(',').map(x => x.trim()).filter(Boolean);
app.use(cors({ origin(origin, callback) { if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) return callback(null, true); return callback(new Error('Origin tidak diizinkan oleh CORS')); } }));
app.use(express.json({limit:'1mb'}));
const { requireAuth } = registerAuthRoutes(app, pool, asyncRoute);
const tables = {products:{fields:['sku','barcode','name','category_id','unit_id','purchase_price','selling_price','min_stock','active'],search:['sku','barcode','name']},categories:{fields:['name'],search:['name']},units:{fields:['name','abbreviation'],search:['name','abbreviation']},warehouses:{fields:['name'],search:['name']},suppliers:{fields:['name','phone','address'],search:['name','phone']},customers:{fields:['name','phone','address'],search:['name','phone']},cash_entries:{fields:['entry_type','category','description','amount'],search:['category','description']}};
app.get('/api/health', asyncRoute(async(req,res)=>{await pool.query('SELECT 1');res.json({ok:true,database:'connected'});}));

// KATALOG PRODUK PUBLIK UNTUK HALAMAN PEMBELI
app.get('/api/store/products', asyncRoute(async (req, res) => {
  const result = await pool.query(`
    SELECT
      p.id,
      p.sku,
      p.name,
      p.selling_price,
      c.name AS category,
      u.name AS unit,
      COALESCE(SUM(sb.qty), 0)::numeric AS stock
    FROM products p
    LEFT JOIN categories c ON c.id = p.category_id
    LEFT JOIN units u ON u.id = p.unit_id
    LEFT JOIN stock_balances sb ON sb.product_id = p.id
    WHERE p.active = TRUE
    GROUP BY p.id, c.name, u.name
    ORDER BY p.name ASC
  `);

  res.json(result.rows);
}));


// CHECKOUT PELANGGAN TANPA LOGIN
app.post('/api/store/orders', asyncRoute(async (req, res) => {
  const {
    customer_name,
    customer_phone,
    delivery_type = 'Ambil di toko',
    customer_address = '',
    payment_method,
    items = []
  } = req.body;

  // Validasi data pembeli
  if (
    !customer_name?.trim() ||
    !customer_phone?.trim() ||
    !payment_method ||
    !Array.isArray(items) ||
    items.length === 0
  ) {
    return res.status(400).json({
      error: 'Nama, nomor WhatsApp, pembayaran, dan barang wajib diisi.'
    });
  }

  if (!['Ambil di toko', 'Diantar'].includes(delivery_type)) {
    return res.status(400).json({
      error: 'Pilihan pengiriman tidak valid.'
    });
  }

  if (delivery_type === 'Diantar' && !customer_address.trim()) {
    return res.status(400).json({
      error: 'Alamat pengiriman wajib diisi.'
    });
  }

  if (!['Tunai saat pengambilan', 'Transfer Bank'].includes(payment_method)) {
    return res.status(400).json({
      error: 'Metode pembayaran tidak valid.'
    });
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // Gabungkan produk yang sama jika dikirim lebih dari sekali
    const groupedItems = new Map();

    for (const item of items) {
      const productId = Number(item.product_id);
      const qty = Number(item.qty);

      if (
        !Number.isInteger(productId) ||
        productId <= 0 ||
        !Number.isFinite(qty) ||
        qty <= 0
      ) {
        throw Error('Produk atau jumlah pesanan tidak valid.');
      }

      groupedItems.set(
        productId,
        (groupedItems.get(productId) || 0) + qty
      );
    }

    let subtotal = 0;
    const orderItems = [];

    for (const [productId, qty] of groupedItems) {
      // Harga selalu diambil dari database, bukan browser pembeli
      const result = await client.query(`
        SELECT
          p.id,
          p.name,
          p.selling_price,
          COALESCE((
            SELECT SUM(sb.qty)
            FROM stock_balances sb
            WHERE sb.product_id = p.id
          ), 0) AS stock
        FROM products p
        WHERE p.id = $1 AND p.active = TRUE
      `, [productId]);

      const product = result.rows[0];

      if (!product) {
        throw Error('Ada produk yang tidak ditemukan atau tidak aktif.');
      }

      if (Number(product.stock) < qty) {
        throw Error(`Stok ${product.name} tidak mencukupi.`);
      }

      const price = Number(product.selling_price);
      const lineTotal = Math.round(price * qty * 100) / 100;

      subtotal += lineTotal;

      orderItems.push({
        product_id: product.id,
        product_name: product.name,
        qty,
        price,
        line_total: lineTotal
      });
    }

    subtotal = Math.round(subtotal * 100) / 100;

    const orderNo =
      'ORD-' + Date.now() + '-' +
      randomBytes(2).toString('hex').toUpperCase();

    // Simpan pesanan utama
    const orderResult = await client.query(`
      INSERT INTO store_orders (
        order_no,
        customer_name,
        customer_phone,
        delivery_type,
        customer_address,
        payment_method,
        payment_status,
        order_status,
        subtotal,
        total
      )
      VALUES ($1,$2,$3,$4,$5,$6,'Belum Dibayar',
              'Menunggu Konfirmasi',$7,$7)
      RETURNING *
    `, [
      orderNo,
      customer_name.trim(),
      customer_phone.trim(),
      delivery_type,
      customer_address.trim(),
      payment_method,
      subtotal
    ]);

    const order = orderResult.rows[0];

    // Simpan detail produk pesanan
    for (const item of orderItems) {
      await client.query(`
        INSERT INTO store_order_items (
          order_id,
          product_id,
          product_name,
          qty,
          price,
          line_total
        )
        VALUES ($1,$2,$3,$4,$5,$6)
      `, [
        order.id,
        item.product_id,
        item.product_name,
        item.qty,
        item.price,
        item.line_total
      ]);
    }

    await client.query('COMMIT');

    res.status(201).json({
      message: 'Pesanan berhasil dibuat.',
      order,
      items: orderItems
    });

  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}));

app.use('/api', requireAuth);

// Pembatasan hak akses Admin dan Kasir
app.use('/api', (req, res, next) => {
  if (req.user.role === 'admin') {
    return next();
  }

  const method = req.method;
  const path = req.path;

  const cashierAllowed =
    (method === 'GET' && (
      path === '/bootstrap' ||
      path === '/sales' ||
      /^\/ledger\/sales\/\d+$/.test(path) ||
      path === '/stock' ||
      path === '/ledger/stock' ||
      /^\/(products|categories|units|warehouses|suppliers|customers)$/.test(path)
    )) ||
    (method === 'POST' && path === '/sales');

  if (!cashierAllowed) {
    return res.status(403).json({
      error: 'Akses ditolak. Fitur ini hanya tersedia untuk Admin.'
    });
  }

  next();
});

// =====================================
// PESANAN ONLINE - KHUSUS ADMIN
// =====================================

// Daftar semua pesanan pelanggan
app.get('/api/store/orders', asyncRoute(async (req, res) => {
  const result = await pool.query(`
    SELECT *
    FROM store_orders
    ORDER BY created_at DESC, id DESC
    LIMIT 500
  `);

  res.json(result.rows);
}));

// Detail pesanan dan barang yang dibeli
app.get('/api/store/orders/:id', asyncRoute(async (req, res) => {
  const orderResult = await pool.query(
    'SELECT * FROM store_orders WHERE id = $1',
    [req.params.id]
  );

  if (!orderResult.rowCount) {
    return res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
  }

  const itemsResult = await pool.query(`
    SELECT *
    FROM store_order_items
    WHERE order_id = $1
    ORDER BY id ASC
  `, [req.params.id]);

  res.json({
    order: orderResult.rows[0],
    items: itemsResult.rows
  });
}));

// Ubah status pesanan
app.patch('/api/store/orders/:id/status', asyncRoute(async (req, res) => {
  
const allowedStatuses = [
  'Menunggu Konfirmasi',
  'Diproses',
  'Siap Diambil',
  'Dalam Pengiriman',
  'Ditolak'
];


  const { order_status } = req.body;

  if (!allowedStatuses.includes(order_status)) {
    return res.status(400).json({
      error: 'Status pesanan tidak valid.'
    });
  }

// KONFIRMASI PEMBAYARAN PESANAN ONLINE
app.patch('/api/store/orders/:id/payment', asyncRoute(async (req, res) => {
  const { payment_status } = req.body;

  if (!['Belum Dibayar', 'Dibayar'].includes(payment_status)) {
    return res.status(400).json({
      error: 'Status pembayaran tidak valid.'
    });
  }

  const orderResult = await pool.query(
    'SELECT * FROM store_orders WHERE id = $1',
    [req.params.id]
  );

  if (!orderResult.rowCount) {
    return res.status(404).json({
      error: 'Pesanan tidak ditemukan.'
    });
  }

  const order = orderResult.rows[0];

  if (order.sale_id) {
    return res.status(400).json({
      error: 'Pesanan sudah menjadi transaksi penjualan.'
    });
  }

  if (order.order_status === 'Ditolak') {
    return res.status(400).json({
      error: 'Pesanan yang ditolak tidak dapat dikonfirmasi pembayarannya.'
    });
  }

  const result = await pool.query(`
    UPDATE store_orders
    SET payment_status = $1
    WHERE id = $2
    RETURNING *
  `, [payment_status, req.params.id]);

  res.json({
    message: 'Status pembayaran berhasil diperbarui.',
    order: result.rows[0]
  });
}));

  const result = await pool.query(`
    UPDATE store_orders
    SET order_status = $1
    WHERE id = $2
    RETURNING *
  `, [order_status, req.params.id]);

  if (!result.rowCount) {
    return res.status(404).json({
      error: 'Pesanan tidak ditemukan.'
    });
  }

  res.json({
    message: 'Status pesanan berhasil diperbarui.',
    order: result.rows[0]
  });
}));

registerAccountingRoutes(app, pool, asyncRoute);
registerTransactionRoutes(app, pool, asyncRoute);
registerCashRoutes(app, pool, asyncRoute);

app.get('/api/bootstrap', asyncRoute(async(req,res)=>{const q=await pool.query(`SELECT (SELECT count(*) FROM products)::int products,(SELECT count(*) FROM customers)::int customers,(SELECT count(*) FROM suppliers)::int suppliers,(SELECT count(*) FROM sales)::int sales,(SELECT COALESCE(sum(total),0) FROM sales WHERE created_at::date=CURRENT_DATE) today_sales,(SELECT COALESCE(sum(qty),0) FROM stock_balances) total_stock`);res.json(q.rows[0]);}));
app.get('/api/:table', asyncRoute(async(req,res,next)=>{const t=tables[req.params.table]; if(!t)return next(); const term=(req.query.q||'').trim(); let sql=`SELECT * FROM ${req.params.table}`;let vals=[]; if(term){vals=[`%${term}%`];sql+=` WHERE `+t.search.map(f=>`CAST(${f} AS TEXT) ILIKE $1`).join(' OR ');} sql+=' ORDER BY id DESC LIMIT 500'; const r=await pool.query(sql,vals);res.json(r.rows);}));
app.post('/api/:table', asyncRoute(async(req,res,next)=>{const name=req.params.table,t=tables[name];if(!t)return next();const keys=t.fields.filter(k=>req.body[k]!==undefined);if(!keys.length)return res.status(400).json({error:'Tidak ada data'});const vals=keys.map(k=>req.body[k]);const sql=`INSERT INTO ${name} (${keys.join(',')}) VALUES (${keys.map((_,i)=>`$${i+1}`).join(',')}) RETURNING *`;const r=await pool.query(sql,vals);res.status(201).json(r.rows[0]);}));
app.put('/api/:table/:id', asyncRoute(async(req,res)=>{const name=req.params.table,t=tables[name];if(!t)return res.status(404).json({error:'Modul tidak ditemukan'});const keys=t.fields.filter(k=>req.body[k]!==undefined);if(!keys.length)return res.status(400).json({error:'Tidak ada perubahan'});const vals=keys.map(k=>req.body[k]);vals.push(req.params.id);const r=await pool.query(`UPDATE ${name} SET ${keys.map((k,i)=>`${k}=$${i+1}`).join(',')} WHERE id=$${vals.length} RETURNING *`,vals);if(!r.rowCount)return res.status(404).json({error:'Data tidak ditemukan'});res.json(r.rows[0]);}));
app.delete('/api/:table/:id', asyncRoute(async(req,res)=>{const name=req.params.table;if(!tables[name])return res.status(404).json({error:'Modul tidak ditemukan'});const r=await pool.query(`DELETE FROM ${name} WHERE id=$1 RETURNING id`,[req.params.id]);if(!r.rowCount)return res.status(404).json({error:'Data tidak ditemukan'});res.json({ok:true});}));
app.get('/api/stock',asyncRoute(async(req,res)=>{const r=await pool.query(`SELECT p.id,p.sku,p.barcode,p.name,p.selling_price,p.min_stock,COALESCE(sum(sb.qty),0) qty,w.name warehouse FROM products p CROSS JOIN warehouses w LEFT JOIN stock_balances sb ON sb.product_id=p.id AND sb.warehouse_id=w.id GROUP BY p.id,w.id ORDER BY p.name`);res.json(r.rows);}));
app.get('/api/purchases',asyncRoute(async(req,res)=>{const r=await pool.query('SELECT p.*,s.name supplier,w.name warehouse FROM purchases p LEFT JOIN suppliers s ON s.id=p.supplier_id JOIN warehouses w ON w.id=p.warehouse_id ORDER BY p.id DESC LIMIT 300');res.json(r.rows);}));
app.post('/api/purchases',asyncRoute(async(req,res)=>{const {supplier_id,warehouse_id,items=[]}=req.body;if(!warehouse_id||!items.length)return res.status(400).json({error:'Gudang dan barang wajib diisi'});const c=await pool.connect();try{await c.query('BEGIN');let subtotal=0;const lines=[];for(const it of items){const p=(await c.query('SELECT * FROM products WHERE id=$1 FOR UPDATE',[it.product_id])).rows[0];if(!p)throw Error('Produk tidak ditemukan');const qty=Number(it.qty),cost=Number(it.cost??p.purchase_price);if(!(qty>0&&cost>=0))throw Error('Jumlah atau harga beli tidak valid');subtotal+=qty*cost;lines.push({p,qty,cost});}const invoice='PB-'+Date.now();const pur=(await c.query('INSERT INTO purchases(invoice_no,supplier_id,warehouse_id,subtotal,total) VALUES($1,$2,$3,$4,$4) RETURNING *',[invoice,supplier_id||null,warehouse_id,subtotal])).rows[0];for(const x of lines){await c.query('INSERT INTO purchase_items(purchase_id,product_id,qty,cost,line_total) VALUES($1,$2,$3,$4,$5)',[pur.id,x.p.id,x.qty,x.cost,x.qty*x.cost]);await c.query('INSERT INTO stock_balances(product_id,warehouse_id,qty) VALUES($1,$2,$3) ON CONFLICT(product_id,warehouse_id) DO UPDATE SET qty=stock_balances.qty+EXCLUDED.qty',[x.p.id,warehouse_id,x.qty]);await c.query('INSERT INTO stock_movements(product_id,warehouse_id,movement_type,reference_no,qty,note) VALUES($1,$2,$3,$4,$5,$6)',[x.p.id,warehouse_id,'Pembelian',invoice,x.qty,'Penerimaan barang']);}await c.query('COMMIT');res.status(201).json(pur);}catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}}));
app.get('/api/reports/summary',asyncRoute(async(req,res)=>{const [sales,purchases,low,flow]=await Promise.all([pool.query(`SELECT count(*)::int count,COALESCE(sum(total),0) total FROM sales WHERE created_at::date BETWEEN COALESCE($1::date,CURRENT_DATE-30) AND COALESCE($2::date,CURRENT_DATE)`,[req.query.from||null,req.query.to||null]),pool.query(`SELECT count(*)::int count,COALESCE(sum(total),0) total FROM purchases WHERE created_at::date BETWEEN COALESCE($1::date,CURRENT_DATE-30) AND COALESCE($2::date,CURRENT_DATE)`,[req.query.from||null,req.query.to||null]),pool.query(`SELECT p.sku,p.name,COALESCE(sum(sb.qty),0) qty,p.min_stock FROM products p LEFT JOIN stock_balances sb ON sb.product_id=p.id GROUP BY p.id HAVING COALESCE(sum(sb.qty),0)<=p.min_stock ORDER BY p.name`),pool.query(`SELECT created_at::date AS "day",COALESCE(sum(total),0) total FROM sales WHERE created_at>=CURRENT_DATE-6 GROUP BY 1 ORDER BY 1`)]);res.json({sales:sales.rows[0],purchases:purchases.rows[0],low_stock:low.rows,sales_by_day:flow.rows});}));
app.get('/api/ledger/stock',asyncRoute(async(req,res)=>{const r=await pool.query(`SELECT m.*,p.name product,w.name warehouse FROM stock_movements m JOIN products p ON p.id=m.product_id JOIN warehouses w ON w.id=m.warehouse_id ORDER BY m.id DESC LIMIT 500`);res.json(r.rows);}))
app.use((err,req,res,next)=>{console.error(err);res.status(400).json({error:err.message||'Terjadi kesalahan server'});});
const port=process.env.PORT||4000;
// PROFIL TOKO
app.get('/api/store-profile', asyncRoute(async (req, res) => {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS store_profile (
      id INTEGER PRIMARY KEY,
      store_name VARCHAR(150) NOT NULL DEFAULT '',
      address TEXT DEFAULT '',
      phone VARCHAR(30) DEFAULT '',
      email VARCHAR(150) DEFAULT '',
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await pool.query(`
    INSERT INTO store_profile (id)
    VALUES (1)
    ON CONFLICT (id) DO NOTHING
  `);

  const result = await pool.query(
    'SELECT * FROM store_profile WHERE id = 1'
  );

  res.json(result.rows[0]);
}));

app.put('/api/store-profile', asyncRoute(async (req, res) => {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS store_profile (
      id INTEGER PRIMARY KEY,
      store_name VARCHAR(150) NOT NULL DEFAULT '',
      address TEXT DEFAULT '',
      phone VARCHAR(30) DEFAULT '',
      email VARCHAR(150) DEFAULT '',
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  const { store_name, address, phone, email } = req.body;

  const result = await pool.query(`
    INSERT INTO store_profile
      (id, store_name, address, phone, email, updated_at)
    VALUES (1, $1, $2, $3, $4, CURRENT_TIMESTAMP)
    ON CONFLICT (id) DO UPDATE SET
      store_name = EXCLUDED.store_name,
      address = EXCLUDED.address,
      phone = EXCLUDED.phone,
      email = EXCLUDED.email,
      updated_at = CURRENT_TIMESTAMP
    RETURNING *
  `, [
    store_name || '',
    address || '',
    phone || '',
    email || ''
  ]);

  res.json(result.rows[0]);
}));
app.listen(port, '0.0.0.0', ()=>console.log(`iPOS-style API listening on ${port}`));
