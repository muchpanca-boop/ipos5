import bcrypt from 'bcryptjs';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

const sha256 = value =>
  createHash('sha256').update(value).digest('hex');

const getToken = req => {
  const header = req.headers.authorization || '';
  return header.startsWith('Bearer ')
    ? header.slice(7)
    : null;
};

export function registerAuthRoutes(app, pool, asyncRoute) {

  // Pendaftaran Admin pertama, hanya bisa digunakan sekali
  app.post('/api/auth/setup-admin', asyncRoute(async (req, res) => {
    const { username, password, setupKey } = req.body;

    if (!username || !password || !setupKey) {
      return res.status(400).json({
        error: 'Username, password, dan kunci wajib diisi'
      });
    }

    if (!/^[a-zA-Z0-9_.-]{3,30}$/.test(username)) {
      return res.status(400).json({
        error: 'Username harus 3-30 karakter'
      });
    }

    if (password.length < 10) {
      return res.status(400).json({
        error: 'Password minimal 10 karakter'
      });
    }

    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      const setup = await client.query(
        'SELECT key_hash FROM app_setup_keys WHERE id=1 FOR UPDATE'
      );

      if (!setup.rowCount) {
        await client.query('ROLLBACK');
        return res.status(403).json({
          error: 'Pendaftaran Admin sudah ditutup'
        });
      }

      const storedHash = setup.rows[0].key_hash;
      const suppliedHash = sha256(setupKey);

      const validKey =
        storedHash.length === suppliedHash.length &&
        timingSafeEqual(
          Buffer.from(storedHash),
          Buffer.from(suppliedHash)
        );

      if (!validKey) {
        await client.query('ROLLBACK');
        return res.status(403).json({
          error: 'Kunci pendaftaran tidak valid'
        });
      }

      const existing = await client.query(
        "SELECT id FROM app_users WHERE role='admin' LIMIT 1"
      );

      if (existing.rowCount) {
        await client.query('ROLLBACK');
        return res.status(409).json({
          error: 'Admin pertama sudah dibuat'
        });
      }

      const duplicate = await client.query(
        'SELECT id FROM app_users WHERE LOWER(username)=LOWER($1)',
        [username]
      );

      if (duplicate.rowCount) {
        await client.query('ROLLBACK');
        return res.status(409).json({
          error: 'Username sudah digunakan'
        });
      }

      const passwordHash = await bcrypt.hash(password, 12);

      const created = await client.query(
        `INSERT INTO app_users
         (username, password_hash, role)
         VALUES ($1, $2, 'admin')
         RETURNING id, username, role`,
        [username, passwordHash]
      );

      // Kunci hanya boleh dipakai sekali
      await client.query('DELETE FROM app_setup_keys WHERE id=1');

      await client.query('COMMIT');

      res.status(201).json({
        ok: true,
        message: 'Admin pertama berhasil dibuat',
        user: created.rows[0]
      });

    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }));

  // Login
  app.post('/api/auth/login', asyncRoute(async (req, res) => {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({
        error: 'Username dan password wajib diisi'
      });
    }

    const result = await pool.query(
      `SELECT id, username, password_hash, role
       FROM app_users
       WHERE LOWER(username)=LOWER($1)
       AND is_active=TRUE
       LIMIT 1`,
      [username]
    );

    if (!result.rowCount) {
      return res.status(401).json({
        error: 'Username atau password salah'
      });
    }

    const user = result.rows[0];
    const valid = await bcrypt.compare(
      password,
      user.password_hash
    );

    if (!valid) {
      return res.status(401).json({
        error: 'Username atau password salah'
      });
    }

    const token = randomBytes(32).toString('hex');
    const tokenHash = sha256(token);

    await pool.query(
      `INSERT INTO app_sessions
       (user_id, token_hash, expires_at)
       VALUES ($1, $2, NOW() + INTERVAL '7 days')`,
      [user.id, tokenHash]
    );

    res.json({
      ok: true,
      token,
      user: {
        id: user.id,
        username: user.username,
        role: user.role
      }
    });
  }));

  // Pemeriksaan sesi login
  const requireAuth = asyncRoute(async (req, res, next) => {
    const token = getToken(req);

    if (!token) {
      return res.status(401).json({
        error: 'Silakan login terlebih dahulu'
      });
    }

    const result = await pool.query(
      `SELECT u.id, u.username, u.role
       FROM app_sessions s
       JOIN app_users u ON u.id=s.user_id
       WHERE s.token_hash=$1
       AND s.expires_at>NOW()
       AND u.is_active=TRUE
       LIMIT 1`,
      [sha256(token)]
    );

    if (!result.rowCount) {
      return res.status(401).json({
        error: 'Sesi tidak valid atau sudah kedaluwarsa'
      });
    }

    req.user = result.rows[0];
    next();
  });

  // Middleware khusus Admin
  const requireAdmin = (req, res, next) => {
    if (req.user.role !== 'admin') {
      return res.status(403).json({
        error: 'Akses hanya untuk Admin'
      });
    }
    next();
  };

  // Melihat daftar pengguna
  app.get('/api/users', requireAuth, requireAdmin, asyncRoute(async (req, res) => {
    const result = await pool.query(`
      SELECT id, username, role, is_active, created_at
      FROM app_users
      ORDER BY id ASC
    `);

    res.json(result.rows);
  }));

  // Membuat akun Kasir
  app.post('/api/users', requireAuth, requireAdmin, asyncRoute(async (req, res) => {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({
        error: 'Username dan password wajib diisi'
      });
    }

    if (!/^[a-zA-Z0-9_.-]{3,30}$/.test(username)) {
      return res.status(400).json({
        error: 'Username harus 3-30 karakter'
      });
    }

    if (password.length < 10) {
      return res.status(400).json({
        error: 'Password minimal 10 karakter'
      });
    }

    const duplicate = await pool.query(
      'SELECT id FROM app_users WHERE LOWER(username)=LOWER($1)',
      [username]
    );

    if (duplicate.rowCount) {
      return res.status(409).json({
        error: 'Username sudah digunakan'
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const result = await pool.query(`
      INSERT INTO app_users (username, password_hash, role)
      VALUES ($1, $2, 'cashier')
      RETURNING id, username, role, is_active, created_at
    `, [username, passwordHash]);

    res.status(201).json({
      ok: true,
      message: 'Akun Kasir berhasil dibuat',
      user: result.rows[0]
    });
  }));

  // Mengaktifkan atau menonaktifkan akun Kasir
  app.patch('/api/users/:id/status', requireAuth, requireAdmin, asyncRoute(async (req, res) => {
    const id = Number(req.params.id);
    const { is_active } = req.body;

    if (!Number.isInteger(id) || id <= 0 || typeof is_active !== 'boolean') {
      return res.status(400).json({
        error: 'ID atau status tidak valid'
      });
    }

    const result = await pool.query(`
      UPDATE app_users
      SET is_active = $1
      WHERE id = $2 AND role = 'cashier'
      RETURNING id, username, role, is_active
    `, [is_active, id]);

    if (!result.rowCount) {
      return res.status(404).json({
        error: 'Akun Kasir tidak ditemukan'
      });
    }

    if (!is_active) {
      await pool.query(
        'DELETE FROM app_sessions WHERE user_id=$1',
        [id]
      );
    }

    res.json({
      ok: true,
      user: result.rows[0]
    });
  }));

  // Mengganti password Kasir
  app.patch('/api/users/:id/password', requireAuth, requireAdmin, asyncRoute(async (req, res) => {
    const id = Number(req.params.id);
    const { password } = req.body;

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        error: 'ID pengguna tidak valid'
      });
    }

    if (!password || password.length < 10) {
      return res.status(400).json({
        error: 'Password minimal 10 karakter'
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const result = await pool.query(`
      UPDATE app_users
      SET password_hash = $1
      WHERE id = $2 AND role = 'cashier'
      RETURNING id, username, role
    `, [passwordHash, id]);

    if (!result.rowCount) {
      return res.status(404).json({
        error: 'Akun Kasir tidak ditemukan'
      });
    }

    await pool.query(
      'DELETE FROM app_sessions WHERE user_id=$1',
      [id]
    );

    res.json({
      ok: true,
      message: 'Password Kasir berhasil diganti'
    });
  }));

  // Identitas pengguna yang sedang login
  app.get('/api/auth/me', requireAuth, (req, res) => {
    res.json({ user: req.user });
  });

  // Logout
  app.post('/api/auth/logout', asyncRoute(async (req, res) => {
    const token = getToken(req);

    if (token) {
      await pool.query(
        'DELETE FROM app_sessions WHERE token_hash=$1',
        [sha256(token)]
      );
    }

    res.json({ ok: true, message: 'Berhasil logout' });
  }));

  return { requireAuth };
}
