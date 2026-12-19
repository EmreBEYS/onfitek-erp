-- Sprint 00-02: stok yönetimi

CREATE TABLE categories (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  name_key    TEXT NOT NULL UNIQUE,
  active      INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);

CREATE TABLE brands (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  name_key    TEXT NOT NULL UNIQUE,
  active      INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);

CREATE TABLE units (
  id             TEXT PRIMARY KEY,
  name           TEXT NOT NULL,
  name_key       TEXT NOT NULL UNIQUE,
  allow_decimal  INTEGER NOT NULL DEFAULT 0 CHECK (allow_decimal IN (0,1)),
  active         INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  created_at     TEXT NOT NULL,
  updated_at     TEXT NOT NULL
);

CREATE TABLE warehouses (
  id          TEXT PRIMARY KEY,
  code        TEXT NOT NULL UNIQUE,
  name        TEXT NOT NULL,
  name_key    TEXT NOT NULL UNIQUE,
  address     TEXT,
  is_default  INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0,1)),
  active      INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);

CREATE TABLE products (
  id                   TEXT PRIMARY KEY,
  code                 TEXT NOT NULL UNIQUE,
  barcode              TEXT,
  name                 TEXT NOT NULL,
  category_id          TEXT REFERENCES categories (id) ON DELETE RESTRICT,
  brand_id             TEXT REFERENCES brands (id) ON DELETE RESTRICT,
  model                TEXT,
  unit_id              TEXT NOT NULL REFERENCES units (id) ON DELETE RESTRICT,
  purchase_price_minor INTEGER NOT NULL DEFAULT 0 CHECK (purchase_price_minor >= 0),
  sale_price_minor     INTEGER NOT NULL DEFAULT 0 CHECK (sale_price_minor >= 0),
  vat_rate             INTEGER NOT NULL DEFAULT 20 CHECK (vat_rate BETWEEN 0 AND 100),
  currency             TEXT NOT NULL DEFAULT 'TRY' CHECK (currency IN ('TRY','USD','EUR','GBP')),
  min_stock_milli      INTEGER NOT NULL DEFAULT 0 CHECK (min_stock_milli >= 0),
  max_stock_milli      INTEGER NOT NULL DEFAULT 0 CHECK (max_stock_milli >= 0),
  description          TEXT,
  active               INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  search_text          TEXT NOT NULL DEFAULT '',
  created_at           TEXT NOT NULL,
  updated_at           TEXT NOT NULL
);
CREATE UNIQUE INDEX ux_products_barcode ON products (barcode) WHERE barcode IS NOT NULL;
CREATE INDEX idx_products_category ON products (category_id);
CREATE INDEX idx_products_brand ON products (brand_id);
CREATE INDEX idx_products_active ON products (active);

-- Hareketler değiştirilmez ve silinmez; iptal ters hareketle yapılır.
-- type: opening (açılış), in (giriş), out (çıkış), transfer, count_in / count_out (sayım farkı)
CREATE TABLE stock_movements (
  id                   TEXT PRIMARY KEY,
  movement_no          TEXT NOT NULL UNIQUE,
  product_id           TEXT NOT NULL REFERENCES products (id) ON DELETE RESTRICT,
  source_warehouse_id  TEXT REFERENCES warehouses (id) ON DELETE RESTRICT,
  target_warehouse_id  TEXT REFERENCES warehouses (id) ON DELETE RESTRICT,
  type                 TEXT NOT NULL CHECK (type IN ('opening','in','out','transfer','count_in','count_out')),
  quantity_milli       INTEGER NOT NULL CHECK (quantity_milli > 0),
  unit_cost_minor      INTEGER NOT NULL DEFAULT 0 CHECK (unit_cost_minor >= 0),
  total_cost_minor     INTEGER NOT NULL DEFAULT 0 CHECK (total_cost_minor >= 0),
  movement_date        TEXT NOT NULL,
  description          TEXT,
  reversal_of          TEXT UNIQUE REFERENCES stock_movements (id) ON DELETE RESTRICT,
  created_at           TEXT NOT NULL,
  CHECK (
    (type IN ('opening','in','count_in') AND target_warehouse_id IS NOT NULL AND source_warehouse_id IS NULL)
    OR (type IN ('out','count_out') AND source_warehouse_id IS NOT NULL AND target_warehouse_id IS NULL)
    OR (type = 'transfer' AND source_warehouse_id IS NOT NULL AND target_warehouse_id IS NOT NULL
        AND source_warehouse_id <> target_warehouse_id)
  )
);
CREATE INDEX idx_stock_movements_product ON stock_movements (product_id);
CREATE INDEX idx_stock_movements_date ON stock_movements (movement_date);
CREATE INDEX idx_stock_movements_source ON stock_movements (source_warehouse_id);
CREATE INDEX idx_stock_movements_target ON stock_movements (target_warehouse_id);

CREATE TRIGGER trg_stock_movements_no_delete BEFORE DELETE ON stock_movements
BEGIN SELECT RAISE(ABORT, 'Stok hareketleri silinemez; iptal için ters hareket oluşturun.'); END;

CREATE TRIGGER trg_stock_movements_no_update BEFORE UPDATE ON stock_movements
BEGIN SELECT RAISE(ABORT, 'Stok hareketleri değiştirilemez; iptal için ters hareket oluşturun.'); END;

-- Her hareketin depo bazında işaretli etkisi. Bakiye bu görünümden hesaplanır.
-- Transfer, kaynakta eksi ve hedefte artı iki satır üretir; toplam etkisi sıfırdır.
CREATE VIEW v_stock_effects AS
SELECT id AS movement_id, product_id, target_warehouse_id AS warehouse_id,
       quantity_milli AS delta_milli, total_cost_minor AS delta_value_minor, movement_date
  FROM stock_movements WHERE type IN ('opening','in','count_in','transfer')
UNION ALL
SELECT id, product_id, source_warehouse_id,
       -quantity_milli, -total_cost_minor, movement_date
  FROM stock_movements WHERE type IN ('out','count_out','transfer');

-- Sistem referans verileri (demo verisi değildir)
INSERT INTO units (id, name, name_key, allow_decimal, created_at, updated_at) VALUES
  ('00000000-0000-4000-8000-000000000101', 'Adet',  'adet',  0, strftime('%Y-%m-%dT%H:%M:%fZ','now'), strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  ('00000000-0000-4000-8000-000000000102', 'Kg',    'kg',    1, strftime('%Y-%m-%dT%H:%M:%fZ','now'), strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  ('00000000-0000-4000-8000-000000000103', 'Metre', 'metre', 1, strftime('%Y-%m-%dT%H:%M:%fZ','now'), strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  ('00000000-0000-4000-8000-000000000104', 'Litre', 'litre', 1, strftime('%Y-%m-%dT%H:%M:%fZ','now'), strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  ('00000000-0000-4000-8000-000000000105', 'Koli',  'koli',  0, strftime('%Y-%m-%dT%H:%M:%fZ','now'), strftime('%Y-%m-%dT%H:%M:%fZ','now'));

INSERT INTO warehouses (id, code, name, name_key, is_default, created_at, updated_at) VALUES
  ('00000000-0000-4000-8000-000000000201', 'DEP-001', 'Merkez Depo', 'merkez depo', 1,
   strftime('%Y-%m-%dT%H:%M:%fZ','now'), strftime('%Y-%m-%dT%H:%M:%fZ','now'));
