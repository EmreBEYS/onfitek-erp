-- Sprint 00-04: satış yönetimi
--
-- Satış fişi (mali belge DEĞİLDİR; resmî fatura Sprint 00-08'de).
-- Onaylanan fiş tek transaction'da şunları üretir:
--   • her satır için bir stok çıkış hareketi (stock_movements, source_type = 'sales')
--   • belge toplamı kadar bir cari BORÇ hareketi (account_movements, source_type = 'sales')
-- İptal: fiş silinmez; bağlı tüm hareketler ters kayıtla iptal edilir, fiş durumu 'cancelled' olur.
--
-- Tutarlar kuruş, miktarlar binde bir (milli), iskonto oranı on binde bir (baz puan: %2,5 = 250).
-- Fiyatlar KDV hariçtir. Satır: brüt = miktar × fiyat; iskonto = brüt × oran; net = brüt − iskonto;
-- KDV = net × KDV%; toplam = net + KDV. Yuvarlama satır bazında; belge toplamı satır toplamlarının toplamıdır.

-- Kaynak belge izlenebilirliği (belge → hareket). Mevcut UPDATE tetikleyicileri yalnızca UPDATE'i engeller.
ALTER TABLE stock_movements ADD COLUMN source_type TEXT;
ALTER TABLE stock_movements ADD COLUMN source_id TEXT;
CREATE INDEX idx_stock_movements_source_doc ON stock_movements (source_type, source_id);

ALTER TABLE account_movements ADD COLUMN source_type TEXT;
ALTER TABLE account_movements ADD COLUMN source_id TEXT;
CREATE INDEX idx_account_movements_source_doc ON account_movements (source_type, source_id);

CREATE TABLE sales_documents (
  id                    TEXT PRIMARY KEY,
  document_no           TEXT NOT NULL UNIQUE,
  account_id            TEXT NOT NULL REFERENCES accounts (id) ON DELETE RESTRICT,
  status                TEXT NOT NULL CHECK (status IN ('confirmed','cancelled')),
  document_date         TEXT NOT NULL,
  due_date              TEXT,
  currency              TEXT NOT NULL CHECK (currency IN ('TRY','USD','EUR','GBP')),
  gross_minor           INTEGER NOT NULL CHECK (gross_minor >= 0),
  discount_minor        INTEGER NOT NULL CHECK (discount_minor >= 0),
  net_minor             INTEGER NOT NULL CHECK (net_minor >= 0),
  vat_minor             INTEGER NOT NULL CHECK (vat_minor >= 0),
  total_minor           INTEGER NOT NULL CHECK (total_minor >= 0),
  -- Satılan malın maliyeti (ana para birimi, kayıt anındaki hareketli ortalama).
  cost_minor            INTEGER NOT NULL DEFAULT 0 CHECK (cost_minor >= 0),
  account_movement_id   TEXT UNIQUE REFERENCES account_movements (id) ON DELETE RESTRICT,
  notes                 TEXT,
  cancelled_at          TEXT,
  cancel_reason         TEXT,
  search_text           TEXT NOT NULL DEFAULT '',
  created_at            TEXT NOT NULL,
  updated_at            TEXT NOT NULL,
  CHECK ((status = 'cancelled') = (cancelled_at IS NOT NULL))
);
CREATE INDEX idx_sales_documents_account ON sales_documents (account_id, document_date);
CREATE INDEX idx_sales_documents_date ON sales_documents (document_date);
CREATE INDEX idx_sales_documents_status ON sales_documents (status);

CREATE TABLE sales_lines (
  id                 TEXT PRIMARY KEY,
  document_id        TEXT NOT NULL REFERENCES sales_documents (id) ON DELETE RESTRICT,
  line_no            INTEGER NOT NULL CHECK (line_no > 0),
  product_id         TEXT NOT NULL REFERENCES products (id) ON DELETE RESTRICT,
  warehouse_id       TEXT NOT NULL REFERENCES warehouses (id) ON DELETE RESTRICT,
  quantity_milli     INTEGER NOT NULL CHECK (quantity_milli > 0),
  unit_price_minor   INTEGER NOT NULL CHECK (unit_price_minor >= 0),
  discount_bp        INTEGER NOT NULL DEFAULT 0 CHECK (discount_bp BETWEEN 0 AND 10000),
  vat_rate           INTEGER NOT NULL CHECK (vat_rate BETWEEN 0 AND 100),
  gross_minor        INTEGER NOT NULL CHECK (gross_minor >= 0),
  discount_minor     INTEGER NOT NULL CHECK (discount_minor >= 0),
  net_minor          INTEGER NOT NULL CHECK (net_minor >= 0),
  vat_minor          INTEGER NOT NULL CHECK (vat_minor >= 0),
  total_minor        INTEGER NOT NULL CHECK (total_minor >= 0),
  unit_cost_minor    INTEGER NOT NULL DEFAULT 0 CHECK (unit_cost_minor >= 0),
  cost_minor         INTEGER NOT NULL DEFAULT 0 CHECK (cost_minor >= 0),
  stock_movement_id  TEXT NOT NULL UNIQUE REFERENCES stock_movements (id) ON DELETE RESTRICT,
  description        TEXT,
  UNIQUE (document_id, line_no)
);
CREATE INDEX idx_sales_lines_product ON sales_lines (product_id);

-- Satış satırları değiştirilmez ve silinmez.
CREATE TRIGGER trg_sales_lines_no_delete BEFORE DELETE ON sales_lines
BEGIN SELECT RAISE(ABORT, 'Satış satırları silinemez; belgeyi iptal edin.'); END;

CREATE TRIGGER trg_sales_lines_no_update BEFORE UPDATE ON sales_lines
BEGIN SELECT RAISE(ABORT, 'Satış satırları değiştirilemez; belgeyi iptal edin.'); END;

-- Satış fişleri silinmez; iptal edilmiş fiş bir daha değiştirilemez.
CREATE TRIGGER trg_sales_documents_no_delete BEFORE DELETE ON sales_documents
BEGIN SELECT RAISE(ABORT, 'Satış fişleri silinemez; iptal edin.'); END;

CREATE TRIGGER trg_sales_documents_cancelled_locked BEFORE UPDATE ON sales_documents
WHEN OLD.status = 'cancelled'
BEGIN SELECT RAISE(ABORT, 'İptal edilmiş satış fişi değiştirilemez.'); END;

-- Onaylı fişin tutarları, carisi, numarası ve tarihi sonradan değiştirilemez.
CREATE TRIGGER trg_sales_documents_amounts_locked BEFORE UPDATE OF
  document_no, account_id, document_date, currency, gross_minor, discount_minor, net_minor, vat_minor, total_minor
ON sales_documents
BEGIN SELECT RAISE(ABORT, 'Satış fişinin tutar ve kimlik bilgileri değiştirilemez.'); END;

INSERT INTO settings (key, value, updated_at) VALUES
  ('block_on_risk_limit', '0', strftime('%Y-%m-%dT%H:%M:%fZ','now'));
