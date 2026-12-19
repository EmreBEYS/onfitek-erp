-- Sprint 00-01: çekirdek tablolar
-- Zamanlar UTC ISO-8601 metin, kimlikler UUID metin olarak tutulur.

CREATE TABLE companies (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  tax_office  TEXT,
  tax_number  TEXT,
  phone       TEXT,
  email       TEXT,
  address     TEXT,
  city        TEXT,
  district    TEXT,
  currency    TEXT NOT NULL DEFAULT 'TRY' CHECK (currency IN ('TRY','USD','EUR','GBP')),
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);

CREATE TABLE settings (
  key         TEXT PRIMARY KEY,
  value       TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);

CREATE TABLE audit_logs (
  id          TEXT PRIMARY KEY,
  entity      TEXT NOT NULL,
  entity_id   TEXT,
  action      TEXT NOT NULL,
  details     TEXT,
  created_at  TEXT NOT NULL
);
CREATE INDEX idx_audit_logs_entity ON audit_logs (entity, entity_id);
CREATE INDEX idx_audit_logs_created ON audit_logs (created_at);

-- Okunabilir belge numaraları için sayaçlar (SH-000001, CR-000001 ...)
CREATE TABLE sequences (
  name   TEXT PRIMARY KEY,
  value  INTEGER NOT NULL DEFAULT 0
);

INSERT INTO settings (key, value, updated_at) VALUES
  ('allow_negative_stock', '0', strftime('%Y-%m-%dT%H:%M:%fZ','now'));
