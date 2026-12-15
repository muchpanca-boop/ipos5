
import { randomBytes } from 'node:crypto';

export function registerAccountingRoutes(app, pool, asyncRoute) {
  // DAFTAR AKUN
  app.get('/api/accounting/accounts', asyncRoute(async (req, res) => {
    const result = await pool.query(`
      SELECT id, code, name, account_type, normal_balance, is_active
      FROM accounts
      ORDER BY code
    `);

    res.json(result.rows);
  }));

  // JURNAL UMUM
  app.get('/api/accounting/journals', asyncRoute(async (req, res) => {
    const { from, to } = req.query;

    const result = await pool.query(`
      SELECT
        j.id,
        j.journal_no,
        j.journal_date,
        j.description,
        j.reference_type,
        j.reference_id,
        j.status,
        COALESCE(SUM(d.debit), 0) AS total_debit,
        COALESCE(SUM(d.credit), 0) AS total_credit
      FROM journal_entries j
      LEFT JOIN journal_details d ON d.journal_id = j.id
      WHERE ($1::date IS NULL OR j.journal_date >= $1::date)
        AND ($2::date IS NULL OR j.journal_date <= $2::date)
      GROUP BY j.id
      ORDER BY j.journal_date DESC, j.id DESC
      LIMIT 500
    `, [from || null, to || null]);

    res.json(result.rows);
  }));

  // DETAIL JURNAL
  app.get('/api/accounting/journals/:id', asyncRoute(async (req, res) => {
    const result = await pool.query(`
      SELECT
        j.id,
        j.journal_no,
        j.journal_date,
        j.description,
        j.status,
        d.id AS detail_id,
        d.description AS detail_description,
        a.id AS account_id,
        a.code AS account_code,
        a.name AS account_name,
        d.debit,
        d.credit
      FROM journal_entries j
      JOIN journal_details d ON d.journal_id = j.id
      JOIN accounts a ON a.id = d.account_id
      WHERE j.id = $1
      ORDER BY d.id
    `, [req.params.id]);

    if (!result.rowCount) {
      return res.status(404).json({ error: 'Jurnal tidak ditemukan' });
    }

    res.json(result.rows);
  }));

  // TAMBAH JURNAL MANUAL
  app.post('/api/accounting/journals', asyncRoute(async (req, res) => {
    const {
      journal_date,
      description,
      details
    } = req.body;

    if (!description || !Array.isArray(details) || details.length < 2) {
      return res.status(400).json({
        error: 'Keterangan dan minimal dua baris jurnal wajib diisi'
      });
    }

    let totalDebit = 0;
    let totalCredit = 0;

    for (const item of details) {
      const accountId = Number(item.account_id);
      const debit = Number(item.debit || 0);
      const credit = Number(item.credit || 0);

      if (
        !Number.isInteger(accountId) ||
        accountId <= 0 ||
        !Number.isFinite(debit) ||
        !Number.isFinite(credit) ||
        debit < 0 ||
        credit < 0 ||
        (debit > 0 && credit > 0) ||
        (debit === 0 && credit === 0)
      ) {
        return res.status(400).json({
          error: 'Periksa akun, debit, dan kredit pada setiap baris'
        });
      }

      totalDebit += debit;
      totalCredit += credit;
    }

    if (
      Math.abs(Math.round(totalDebit * 100) - Math.round(totalCredit * 100)) > 0
    ) {
      return res.status(400).json({
        error: 'Total debit dan kredit harus seimbang'
      });
    }

    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      const accountIds = [...new Set(details.map(x => Number(x.account_id)))];

      const accounts = await client.query(`
        SELECT id
        FROM accounts
        WHERE id = ANY($1::bigint[])
          AND is_active = TRUE
      `, [accountIds]);

      if (accounts.rowCount !== accountIds.length) {
        throw new Error('Ada akun yang tidak ditemukan atau sudah nonaktif');
      }

      const journalNo = 'JU-' +
        Date.now() + '-' +
        randomBytes(2).toString('hex').toUpperCase();

      const journal = await client.query(`
        INSERT INTO journal_entries
          (journal_no, journal_date, description, status)
        VALUES
          ($1, COALESCE($2::date, CURRENT_DATE), $3, 'posted')
        RETURNING *
      `, [journalNo, journal_date || null, description]);

      for (const item of details) {
        await client.query(`
          INSERT INTO journal_details
            (journal_id, account_id, description, debit, credit)
          VALUES ($1, $2, $3, $4, $5)
        `, [
          journal.rows[0].id,
          Number(item.account_id),
          item.description || description,
          Number(item.debit || 0),
          Number(item.credit || 0)
        ]);
      }

      await client.query('COMMIT');

      res.status(201).json({
        ok: true,
        message: 'Jurnal berhasil disimpan',
        journal: journal.rows[0]
      });
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }));

  // BUKU BESAR PER AKUN
  app.get('/api/accounting/ledger/:accountId', asyncRoute(async (req, res) => {
    const { from, to } = req.query;

    const result = await pool.query(`
      SELECT
        j.journal_date,
        j.journal_no,
        j.description AS journal_description,
        d.description,
        d.debit,
        d.credit
      FROM journal_details d
      JOIN journal_entries j ON j.id = d.journal_id
      WHERE d.account_id = $1
        AND j.status = 'posted'
        AND ($2::date IS NULL OR j.journal_date >= $2::date)
        AND ($3::date IS NULL OR j.journal_date <= $3::date)
      ORDER BY j.journal_date, j.id, d.id
    `, [req.params.accountId, from || null, to || null]);

    res.json(result.rows);
  }));

  
  // NERACA SALDO
  app.get('/api/accounting/trial-balance', asyncRoute(async (req, res) => {
    const { from, to } = req.query;

    const result = await pool.query(`
      SELECT
        a.id,
        a.code,
        a.name,
        a.account_type,
        a.normal_balance,
        COALESCE(SUM(x.debit), 0) AS total_debit,
        COALESCE(SUM(x.credit), 0) AS total_credit,
        CASE
          WHEN a.normal_balance = 'Debit'
            THEN GREATEST(COALESCE(SUM(x.debit - x.credit), 0), 0)
          ELSE 0
        END AS saldo_debit,
        CASE
          WHEN a.normal_balance = 'Kredit'
            THEN GREATEST(COALESCE(SUM(x.credit - x.debit), 0), 0)
          ELSE 0
        END AS saldo_kredit
      FROM accounts a
      LEFT JOIN (
        SELECT
          d.account_id,
          d.debit,
          d.credit
        FROM journal_details d
        JOIN journal_entries j ON j.id = d.journal_id
        WHERE j.status = 'posted'
          AND ($1::date IS NULL OR j.journal_date >= $1::date)
          AND ($2::date IS NULL OR j.journal_date <= $2::date)
      ) x ON x.account_id = a.id
      WHERE a.is_active = TRUE
      GROUP BY a.id
      ORDER BY a.code
    `, [from || null, to || null]);

    res.json(result.rows);
  }));
  
  // LAPORAN LABA RUGI
  app.get('/api/accounting/profit-loss', asyncRoute(async (req, res) => {
    const { from, to } = req.query;

    const result = await pool.query(`
  SELECT
    a.id,
    a.code,
    a.name,
    a.account_type,
    COALESCE(SUM(
      CASE
        WHEN a.account_type = 'Pendapatan' THEN d.credit - d.debit
        WHEN a.account_type = 'Beban' THEN d.debit - d.credit
        ELSE 0
      END
    ), 0) AS amount
  FROM accounts a
  LEFT JOIN (
    SELECT d.account_id, d.debit, d.credit
    FROM journal_details d
    JOIN journal_entries j ON j.id = d.journal_id
    WHERE j.status = 'posted'
      AND ($1::date IS NULL OR j.journal_date >= $1::date)
      AND ($2::date IS NULL OR j.journal_date <= $2::date)
  ) d ON d.account_id = a.id
  WHERE a.is_active = TRUE
    AND a.account_type IN ('Pendapatan', 'Beban')
  GROUP BY a.id
  ORDER BY a.code
`, [from || null, to || null]);

    const revenue = result.rows
      .filter(row => row.account_type === 'Pendapatan')
      .reduce((sum, row) => sum + Number(row.amount), 0);

    const expenses = result.rows
      .filter(row => row.account_type === 'Beban')
      .reduce((sum, row) => sum + Number(row.amount), 0);

    res.json({
      from: from || null,
      to: to || null,
      revenue,
      expenses,
      net_profit: revenue - expenses,
      details: result.rows
    });
  }));

  // NERACA PER TANGGAL
  app.get('/api/accounting/balance-sheet', asyncRoute(async (req, res) => {
    const { to } = req.query;

   const result = await pool.query(`
  SELECT
    a.id,
    a.code,
    a.name,
    a.account_type,
    a.normal_balance,
    COALESCE(SUM(
      CASE
        WHEN a.normal_balance = 'Debit' THEN d.debit - d.credit
        ELSE d.credit - d.debit
      END
    ), 0) AS balance
  FROM accounts a
  LEFT JOIN (
    SELECT d.account_id, d.debit, d.credit
    FROM journal_details d
    JOIN journal_entries j ON j.id = d.journal_id
    WHERE j.status = 'posted'
      AND j.journal_date <= COALESCE($1::date, CURRENT_DATE)
  ) d ON d.account_id = a.id
  WHERE a.is_active = TRUE
    AND a.account_type IN ('Aset', 'Kewajiban', 'Modal')
  GROUP BY a.id
  ORDER BY a.code
`, [to || null]);

    const profitResult = await pool.query(`
      SELECT COALESCE(SUM(
        CASE
          WHEN a.account_type = 'Pendapatan'
            THEN d.credit - d.debit
          WHEN a.account_type = 'Beban'
            THEN d.debit - d.credit
          ELSE 0
        END
      ), 0) AS net_profit
      FROM journal_details d
      JOIN journal_entries j ON j.id = d.journal_id
      JOIN accounts a ON a.id = d.account_id
      WHERE j.status = 'posted'
        AND j.journal_date <= COALESCE($1::date, CURRENT_DATE)
        AND a.account_type IN ('Pendapatan', 'Beban')
    `, [to || null]);

    const assets = result.rows
      .filter(row => row.account_type === 'Aset')
      .reduce((sum, row) => sum + Number(row.balance), 0);

    const liabilities = result.rows
      .filter(row => row.account_type === 'Kewajiban')
      .reduce((sum, row) => sum + Number(row.balance), 0);

    const capital = result.rows
      .filter(row => row.account_type === 'Modal')
      .reduce((sum, row) => sum + Number(row.balance), 0);

    const netProfit = Number(profitResult.rows[0].net_profit);
    const totalEquity = capital + netProfit;

    res.json({
      as_of: to || null,
      assets,
      liabilities,
      capital,
      net_profit: netProfit,
      total_equity: totalEquity,
      total_liabilities_and_equity: liabilities + totalEquity,
      difference: assets - liabilities - totalEquity,
      details: result.rows
    });
  }));

  // LAPORAN ARUS KAS
  app.get('/api/accounting/cash-flow', asyncRoute(async (req, res) => {
    const { from, to } = req.query;

    const result = await pool.query(`
      SELECT
        j.journal_date,
        j.journal_no,
        j.description,
        a.code AS cash_account_code,
        a.name AS cash_account_name,
        d.debit AS cash_in,
        d.credit AS cash_out,
        COALESCE(
          STRING_AGG(DISTINCT other_account.name, ', '),
          '-'
        ) AS counterpart_accounts,
        CASE
          WHEN BOOL_OR(other_account.code LIKE '14%')
            THEN 'Investasi'
          WHEN BOOL_OR(
            other_account.account_type = 'Modal'
            OR (
              other_account.account_type = 'Kewajiban'
              AND other_account.code NOT IN ('2101', '2102')
            )
          )
            THEN 'Pendanaan'
          ELSE 'Operasional'
        END AS activity
      FROM journal_details d
      JOIN journal_entries j ON j.id = d.journal_id
      JOIN accounts a ON a.id = d.account_id
      LEFT JOIN journal_details other
        ON other.journal_id = j.id
        AND other.id <> d.id
      LEFT JOIN accounts other_account
        ON other_account.id = other.account_id
      WHERE j.status = 'posted'
        AND a.code IN ('1101', '1102')
        AND ($1::date IS NULL OR j.journal_date >= $1::date)
        AND ($2::date IS NULL OR j.journal_date <= $2::date)
      GROUP BY
        d.id, j.id, j.journal_date, j.journal_no,
        j.description, a.code, a.name, d.debit, d.credit
      ORDER BY j.journal_date DESC, j.id DESC
    `, [from || null, to || null]);

    const summary = {
      operating_in: 0,
      operating_out: 0,
      investing_in: 0,
      investing_out: 0,
      financing_in: 0,
      financing_out: 0
    };

    for (const row of result.rows) {
      const prefix = row.activity === 'Investasi'
        ? 'investing'
        : row.activity === 'Pendanaan'
          ? 'financing'
          : 'operating';

      summary[prefix + '_in'] += Number(row.cash_in || 0);
      summary[prefix + '_out'] += Number(row.cash_out || 0);
    }

    summary.net_cash_flow =
      summary.operating_in - summary.operating_out +
      summary.investing_in - summary.investing_out +
      summary.financing_in - summary.financing_out;

    res.json({
      from: from || null,
      to: to || null,
      summary,
      details: result.rows
    });
  }));
}
