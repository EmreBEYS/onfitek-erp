-- Sprint 00-03: cari hesaplar
--
-- Bakiye yönü (işletme açısından):
--   BORÇ (debit)   : cari bize borçlanır      → alacağımız artar  (satış, ödeme yaptık)
--   ALACAK (credit): cari bize ödeme yapar ya da biz cariye borçlanırız
--                                             → alacağımız azalır (tahsilat, alış)
--   Bakiye = Σ borç − Σ alacak.  Bakiye > 0: cari bize borçlu.  Bakiye < 0: biz cariye borçluyuz.
-- Tutarlar para birimi başına ayrı izlenir; farklı para birimleri toplanmaz.

CREATE TABLE accounts (
  id                 TEXT PRIMARY KEY,
  code               TEXT NOT NULL UNIQUE,
  kind               TEXT NOT NULL CHECK (kind IN ('customer','supplier','both')),
  party_type         TEXT NOT NULL CHECK (party_type IN ('individual','corporate')),
  title              TEXT NOT NULL,
  tax_number         TEXT,
  tax_office         TEXT,
  national_id        TEXT,
  contact_person     TEXT,
  phone              TEXT,
  email              TEXT,
  city               TEXT,
  district           TEXT,
  address            TEXT,
  iban               TEXT,
  currency           TEXT NOT NULL DEFAULT 'TRY' CHECK (currency IN ('TRY','USD','EUR','GBP')),
  risk_limit_minor   INTEGER NOT NULL DEFAULT 0 CHECK (risk_limit_minor >= 0),
  payment_term_days  INTEGER NOT NULL DEFAULT 0 CHECK (payment_term_days >= 0),
  description        TEXT,
  active             INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  search_text        TEXT NOT NULL DEFAULT '',
  created_at         TEXT NOT NULL,
  updated_at         TEXT NOT NULL
);
CREATE UNIQUE INDEX ux_accounts_tax_number ON accounts (tax_number) WHERE tax_number IS NOT NULL;
CREATE UNIQUE INDEX ux_accounts_national_id ON accounts (national_id) WHERE national_id IS NOT NULL;
CREATE INDEX idx_accounts_kind ON accounts (kind);
CREATE INDEX idx_accounts_active ON accounts (active);

-- type: opening (açılış), debit (borç kaydı), credit (alacak kaydı),
--       collection (tahsilat → alacak), payment (ödeme → borç), reversal (iptal)
CREATE TABLE account_movements (
  id             TEXT PRIMARY KEY,
  movement_no    TEXT NOT NULL UNIQUE,
  account_id     TEXT NOT NULL REFERENCES accounts (id) ON DELETE RESTRICT,
  type           TEXT NOT NULL CHECK (type IN ('opening','debit','credit','collection','payment','reversal')),
  debit_minor    INTEGER NOT NULL DEFAULT 0 CHECK (debit_minor >= 0),
  credit_minor   INTEGER NOT NULL DEFAULT 0 CHECK (credit_minor >= 0),
  currency       TEXT NOT NULL CHECK (currency IN ('TRY','USD','EUR','GBP')),
  movement_date  TEXT NOT NULL,
  due_date       TEXT,
  description    TEXT,
  reversal_of    TEXT UNIQUE REFERENCES account_movements (id) ON DELETE RESTRICT,
  created_at     TEXT NOT NULL,
  CHECK ((debit_minor > 0 AND credit_minor = 0) OR (credit_minor > 0 AND debit_minor = 0))
);
CREATE INDEX idx_account_movements_account ON account_movements (account_id, movement_date);

CREATE TRIGGER trg_account_movements_no_delete BEFORE DELETE ON account_movements
BEGIN SELECT RAISE(ABORT, 'Cari hareketler silinemez; iptal için ters hareket oluşturun.'); END;

CREATE TRIGGER trg_account_movements_no_update BEFORE UPDATE ON account_movements
BEGIN SELECT RAISE(ABORT, 'Cari hareketler değiştirilemez; iptal için ters hareket oluşturun.'); END;
