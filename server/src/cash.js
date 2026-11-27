
export function registerCashRoutes(app, pool, asyncRoute) {

  // MENAMPILKAN RIWAYAT KAS
  app.get('/api/cash', asyncRoute(async (req, res) => {
    const result = await pool.query(`
      SELECT *
      FROM cash_entries
      ORDER BY id DESC
      LIMIT 500
    `);

    res.json(result.rows);
  }));

  // MENAMBAHKAN KAS MASUK ATAU KAS KELUAR
  app.post('/api/cash', asyncRoute(async (req, res) => {
    const {
      entry_type,
      category,
      description = '',
      amount
    } = req.body;

    const value = Number(amount);

    if (!['Masuk', 'Keluar'].includes(entry_type)) {
      return res.status(400).json({
        error: 'Jenis kas harus Masuk atau Keluar'
      });
    }

    if (!category || !category.trim()) {
      return res.status(400).json({
        error: 'Kategori kas wajib diisi'
      });
    }

    if (!Number.isFinite(value) || value <= 0) {
      return res.status(400).json({
        error: 'Jumlah kas harus lebih dari nol'
      });
    }

    const result = await pool.query(`
      INSERT INTO cash_entries
      (entry_type, category, description, amount)
      VALUES ($1,$2,$3,$4)
      RETURNING *
    `, [
      entry_type,
      category.trim(),
      description,
      value
    ]);

    res.status(201).json(result.rows[0]);
  }));

  // RINGKASAN SALDO KAS
  app.get('/api/cash/summary', asyncRoute(async (req, res) => {
    const result = await pool.query(`
      SELECT
        COALESCE(SUM(
          CASE WHEN entry_type='Masuk'
          THEN amount ELSE 0 END
        ),0) AS total_masuk,

        COALESCE(SUM(
          CASE WHEN entry_type='Keluar'
          THEN amount ELSE 0 END
        ),0) AS total_keluar,

        COALESCE(SUM(
          CASE WHEN entry_type='Masuk'
          THEN amount ELSE -amount END
        ),0) AS saldo

      FROM cash_entries
    `);

    res.json(result.rows[0]);
  }));

}
