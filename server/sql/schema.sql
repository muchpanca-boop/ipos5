CREATE TABLE IF NOT EXISTS categories (id BIGSERIAL PRIMARY KEY, name TEXT NOT NULL UNIQUE);
CREATE TABLE IF NOT EXISTS units (id BIGSERIAL PRIMARY KEY, name TEXT NOT NULL UNIQUE, abbreviation TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS warehouses (id BIGSERIAL PRIMARY KEY, name TEXT NOT NULL UNIQUE);
CREATE TABLE IF NOT EXISTS suppliers (id BIGSERIAL PRIMARY KEY, name TEXT NOT NULL, phone TEXT DEFAULT '', address TEXT DEFAULT '');
CREATE TABLE IF NOT EXISTS customers (id BIGSERIAL PRIMARY KEY, name TEXT NOT NULL, phone TEXT DEFAULT '', address TEXT DEFAULT '');
CREATE TABLE IF NOT EXISTS products (
 id BIGSERIAL PRIMARY KEY, sku TEXT NOT NULL UNIQUE, barcode TEXT UNIQUE, name TEXT NOT NULL,
 category_id BIGINT REFERENCES categories(id) ON DELETE SET NULL, unit_id BIGINT REFERENCES units(id) ON DELETE SET NULL,
 purchase_price NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK(purchase_price>=0), selling_price NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK(selling_price>=0),
 min_stock NUMERIC(14,3) NOT NULL DEFAULT 0, active BOOLEAN NOT NULL DEFAULT TRUE, created_at TIMESTAMPTZ DEFAULT now()
);
CREATE TABLE IF NOT EXISTS stock_balances (product_id BIGINT REFERENCES products(id) ON DELETE CASCADE, warehouse_id BIGINT REFERENCES warehouses(id) ON DELETE CASCADE, qty NUMERIC(14,3) NOT NULL DEFAULT 0, PRIMARY KEY(product_id,warehouse_id));
CREATE TABLE IF NOT EXISTS stock_movements (id BIGSERIAL PRIMARY KEY, product_id BIGINT NOT NULL REFERENCES products(id), warehouse_id BIGINT NOT NULL REFERENCES warehouses(id), movement_type TEXT NOT NULL, reference_no TEXT, qty NUMERIC(14,3) NOT NULL, note TEXT DEFAULT '', created_at TIMESTAMPTZ DEFAULT now());
CREATE TABLE IF NOT EXISTS sales (id BIGSERIAL PRIMARY KEY, invoice_no TEXT NOT NULL UNIQUE, customer_id BIGINT REFERENCES customers(id), warehouse_id BIGINT NOT NULL REFERENCES warehouses(id), subtotal NUMERIC(14,2) NOT NULL, discount NUMERIC(14,2) NOT NULL DEFAULT 0, tax NUMERIC(14,2) NOT NULL DEFAULT 0, total NUMERIC(14,2) NOT NULL, paid NUMERIC(14,2) NOT NULL DEFAULT 0, change_amount NUMERIC(14,2) NOT NULL DEFAULT 0, payment_method TEXT NOT NULL DEFAULT 'Tunai', created_at TIMESTAMPTZ DEFAULT now());
CREATE TABLE IF NOT EXISTS sale_items (id BIGSERIAL PRIMARY KEY, sale_id BIGINT NOT NULL REFERENCES sales(id) ON DELETE CASCADE, product_id BIGINT NOT NULL REFERENCES products(id), qty NUMERIC(14,3) NOT NULL, price NUMERIC(14,2) NOT NULL, discount NUMERIC(14,2) NOT NULL DEFAULT 0, line_total NUMERIC(14,2) NOT NULL);
CREATE TABLE IF NOT EXISTS purchases (id BIGSERIAL PRIMARY KEY, invoice_no TEXT NOT NULL UNIQUE, supplier_id BIGINT REFERENCES suppliers(id), warehouse_id BIGINT NOT NULL REFERENCES warehouses(id), subtotal NUMERIC(14,2) NOT NULL, total NUMERIC(14,2) NOT NULL, created_at TIMESTAMPTZ DEFAULT now());
CREATE TABLE IF NOT EXISTS purchase_items (id BIGSERIAL PRIMARY KEY, purchase_id BIGINT NOT NULL REFERENCES purchases(id) ON DELETE CASCADE, product_id BIGINT NOT NULL REFERENCES products(id), qty NUMERIC(14,3) NOT NULL, cost NUMERIC(14,2) NOT NULL, line_total NUMERIC(14,2) NOT NULL);
CREATE TABLE IF NOT EXISTS cash_entries (id BIGSERIAL PRIMARY KEY, entry_type TEXT NOT NULL CHECK(entry_type IN ('Masuk','Keluar')), category TEXT NOT NULL, description TEXT DEFAULT '', amount NUMERIC(14,2) NOT NULL CHECK(amount>=0), created_at TIMESTAMPTZ DEFAULT now());
CREATE TABLE IF NOT EXISTS app_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
INSERT INTO categories(name) VALUES ('Umum') ON CONFLICT DO NOTHING;
INSERT INTO units(name,abbreviation) VALUES ('Pcs','pcs'),('Box','box') ON CONFLICT DO NOTHING;
INSERT INTO warehouses(name) VALUES ('Gudang Utama') ON CONFLICT DO NOTHING;
INSERT INTO customers(name,phone) VALUES ('Pelanggan Umum','') ON CONFLICT DO NOTHING;
INSERT INTO products(sku,barcode,name,category_id,unit_id,purchase_price,selling_price) SELECT 'BRG-001','899000000001','Contoh Produk',c.id,u.id,8000,10000 FROM categories c,units u WHERE c.name='Umum' AND u.name='Pcs' ON CONFLICT DO NOTHING;
INSERT INTO stock_balances(product_id,warehouse_id,qty) SELECT p.id,w.id,100 FROM products p CROSS JOIN warehouses w ON CONFLICT DO NOTHING;

-- =====================================
-- AUTHENTICATION TABLES
-- =====================================

-- Tabel pengguna Admin dan Kasir
CREATE TABLE IF NOT EXISTS app_users (
    id BIGSERIAL PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'cashier'
        CHECK (role IN ('admin', 'cashier')),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Tabel sesi login
CREATE TABLE IF NOT EXISTS app_sessions (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL
        REFERENCES app_users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index untuk pencarian sesi
CREATE INDEX IF NOT EXISTS idx_app_sessions_user_id
ON app_sessions(user_id);

CREATE INDEX IF NOT EXISTS idx_app_sessions_expires_at
ON app_sessions(expires_at);

-- Kunci pendaftaran Admin pertama
CREATE TABLE IF NOT EXISTS app_setup_keys (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    key_hash TEXT NOT NULL
);
