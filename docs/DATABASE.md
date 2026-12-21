# Veritabanı

SQLite (`node:sqlite`), WAL modu, `PRAGMA foreign_keys = ON`. Dosya: `<userData>/onfitek.db`. Şema `migrations/` altındaki sürümlü SQL dosyalarıyla kurulur; çalışan sürüm `migrations` tablosunda tutulur.

| Migration | İçerik |
| --- | --- |
| `0001_core.sql` | `companies`, `settings`, `audit_logs`, `sequences` |
| `0002_inventory.sql` | `categories`, `brands`, `units`, `warehouses`, `products`, `stock_movements`, `v_stock_effects`, referans veriler (birimler, Merkez Depo) |
| `0003_accounts.sql` | `accounts`, `account_movements` |
| `0004_sales.sql` | `sales_documents`, `sales_lines`; `stock_movements` ve `account_movements` için `source_type`/`source_id`; `block_on_risk_limit` ayarı |

Kurallar: kimlikler UUID (`TEXT`), zamanlar UTC ISO-8601 (`TEXT`), para = kuruş (`INTEGER`), miktar = binde bir (`INTEGER`), boolean = `0/1` + `CHECK`. Her tabloda `created_at`/`updated_at` (hareket tablolarında yalnızca `created_at`, çünkü değişmezler).

## ER diyagramı

```mermaid
erDiagram
  companies {
    TEXT id PK
    TEXT name
    TEXT currency
  }
  settings {
    TEXT key PK
    TEXT value
  }
  audit_logs {
    TEXT id PK
    TEXT entity
    TEXT entity_id
    TEXT action
    TEXT details
  }
  sequences {
    TEXT name PK
    INTEGER value
  }
  migrations {
    INTEGER id PK
    TEXT name
    TEXT checksum
    TEXT applied_at
  }
  categories ||--o{ products : "kategori"
  brands ||--o{ products : "marka"
  units ||--o{ products : "birim"
  products ||--o{ stock_movements : "hareketleri"
  warehouses ||--o{ stock_movements : "kaynak"
  warehouses ||--o{ stock_movements : "hedef"
  stock_movements ||--o| stock_movements : "reversal_of (iptal)"
  accounts ||--o{ account_movements : "hareketleri"
  account_movements ||--o| account_movements : "reversal_of (iptal)"
  accounts ||--o{ sales_documents : "satışları"
  sales_documents ||--|{ sales_lines : "satırları"
  sales_documents ||--o| account_movements : "cari borç"
  sales_lines ||--|| stock_movements : "stok çıkışı"
  products ||--o{ sales_lines : "ürün"
  warehouses ||--o{ sales_lines : "depo"

  categories {
    TEXT id PK
    TEXT name
    TEXT name_key UK
    INTEGER active
  }
  brands {
    TEXT id PK
    TEXT name
    TEXT name_key UK
  }
  units {
    TEXT id PK
    TEXT name
    TEXT name_key UK
    INTEGER allow_decimal
  }
  warehouses {
    TEXT id PK
    TEXT code UK
    TEXT name
    INTEGER is_default
    INTEGER active
  }
  products {
    TEXT id PK
    TEXT code UK
    TEXT barcode UK "kısmi: NULL olmayanlar"
    TEXT name
    TEXT category_id FK
    TEXT brand_id FK
    TEXT unit_id FK
    INTEGER purchase_price_minor
    INTEGER sale_price_minor
    INTEGER vat_rate
    TEXT currency
    INTEGER min_stock_milli
    INTEGER max_stock_milli
    INTEGER active
    TEXT search_text
  }
  stock_movements {
    TEXT id PK
    TEXT movement_no UK
    TEXT product_id FK
    TEXT source_warehouse_id FK
    TEXT target_warehouse_id FK
    TEXT type
    INTEGER quantity_milli
    INTEGER unit_cost_minor
    INTEGER total_cost_minor
    TEXT movement_date
    TEXT reversal_of UK
  }
  accounts {
    TEXT id PK
    TEXT code UK
    TEXT kind
    TEXT party_type
    TEXT title
    TEXT tax_number UK "kısmi"
    TEXT national_id UK "kısmi"
    TEXT iban
    TEXT currency
    INTEGER risk_limit_minor
    INTEGER payment_term_days
    INTEGER active
    TEXT search_text
  }
  account_movements {
    TEXT id PK
    TEXT movement_no UK
    TEXT account_id FK
    TEXT type
    INTEGER debit_minor
    INTEGER credit_minor
    TEXT currency
    TEXT movement_date
    TEXT due_date
    TEXT reversal_of UK
    TEXT source_type "sales"
    TEXT source_id
  }
  sales_documents {
    TEXT id PK
    TEXT document_no UK
    TEXT account_id FK
    TEXT status "confirmed/cancelled"
    TEXT document_date
    TEXT due_date
    TEXT currency
    INTEGER gross_minor
    INTEGER discount_minor
    INTEGER net_minor
    INTEGER vat_minor
    INTEGER total_minor
    INTEGER cost_minor
    TEXT account_movement_id FK
    TEXT cancelled_at
  }
  sales_lines {
    TEXT id PK
    TEXT document_id FK
    INTEGER line_no
    TEXT product_id FK
    TEXT warehouse_id FK
    INTEGER quantity_milli
    INTEGER unit_price_minor
    INTEGER discount_bp
    INTEGER vat_rate
    INTEGER net_minor
    INTEGER vat_minor
    INTEGER total_minor
    INTEGER unit_cost_minor
    TEXT stock_movement_id FK
  }
```

## Bütünlük kuralları (veritabanı düzeyinde)

| Kural | Mekanizma |
| --- | --- |
| Hareketi olan ürün/cari/depo silinemez | `FOREIGN KEY … ON DELETE RESTRICT` |
| Hareket silinemez ve değiştirilemez | `BEFORE DELETE` / `BEFORE UPDATE` tetikleyicileri (`RAISE(ABORT)`) |
| Aynı hareket iki kez iptal edilemez | `reversal_of` üzerinde `UNIQUE` |
| Stok hareketinin depo yönü türe uygun olmalı | `CHECK` (giriş → yalnızca hedef, çıkış → yalnızca kaynak, transfer → ikisi farklı) |
| Cari hareket ya borç ya alacaktır | `CHECK ((debit>0 AND credit=0) OR (credit>0 AND debit=0))` |
| Stok kodu / cari kodu / barkod / vergi no / TCKN benzersiz | `UNIQUE` ve boş olmayanlar için kısmi `UNIQUE INDEX` |
| Negatif fiyat, stok seviyesi, risk limiti, vade yok | `CHECK` |
| Hareket numaraları sıralı | `sequences` tablosu (aynı transaction'da artar, rollback'te geri döner) |
| Satış fişi ve satırı silinemez; satır değiştirilemez | `BEFORE DELETE` / `BEFORE UPDATE` tetikleyicileri |
| Onaylı fişin numarası, carisi, tarihi, para birimi ve tutarları değiştirilemez; iptal edilmiş fiş tamamen kilitli | `BEFORE UPDATE OF …` ve `WHEN OLD.status='cancelled'` tetikleyicileri |
| Fiş durumu ile iptal zamanı tutarlı | `CHECK ((status='cancelled') = (cancelled_at IS NOT NULL))` |
| Bir stok/cari hareketi tek satış satırına/fişine bağlı | `stock_movement_id UNIQUE`, `account_movement_id UNIQUE` |

## Hareket türleri

**Stok** (`stock_movements.type`): `opening` açılış · `in` giriş · `out` çıkış · `transfer` · `count_in` / `count_out` sayım farkı. İptal hareketi ters türde (giriş→çıkış, çıkış→giriş, transfer→ters transfer) ve `reversal_of` dolu bir satırdır.

**Cari** (`account_movements.type`): `opening` açılış · `debit` borç kaydı · `credit` alacak kaydı · `collection` tahsilat (alacak yazar) · `payment` ödeme (borç yazar) · `reversal` iptal (borç/alacak yer değiştirir).

### Borç / alacak yönü

```
Bakiye = Σ borç − Σ alacak
Bakiye > 0  →  "Borçlu"   : cari bize borçlu (alacağımız var)
Bakiye < 0  →  "Alacaklı" : biz cariye borçluyuz
```

| İşlem | Müşteri | Tedarikçi |
| --- | --- | --- |
| Satış / fatura kesildi | borç (bakiye ↑) | — |
| Tahsilat | alacak (bakiye ↓) | girilemez |
| Alış / fatura alındı | — | alacak (bakiye ↓, eksiye gider) |
| Ödeme | girilemez | borç (bakiye ↑, sıfıra yaklaşır) |

Bu yön `tests/accounts.test.ts` içinde sayısal örneklerle doğrulanır.

**Satış fişi** (`sales_documents`): onayda her satır için `stock_movements` (`out`) ve belge toplamı için `account_movements` (`debit`) üretir; bu hareketlerde `source_type='sales'`, `source_id=<fiş id>` doludur. Belgeye bağlı hareket tek başına iptal edilemez (servis kuralı); fiş iptali tüm bağlı hareketlerin ters kaydını aynı transaction'da üretir. İskonto oranı baz puandır (`discount_bp`: %2,5 = 250).

## Sorgu notları

- `v_stock_effects`: her hareketi `(depo, ürün, delta_milli, delta_value_minor)` satır(lar)ına açar. Depo bakiyesi `SUM(delta_milli) GROUP BY warehouse`, toplam bakiye `GROUP BY product`.
- Dizinler: ürün kategori/marka/aktiflik, hareket ürün/tarih/depo, cari hareket `(account_id, movement_date)`.
- Sıralama `COLLATE NOCASE` ile ASCII büyük/küçük harfe duyarsızdır; Türkçe harfler (Ç, Ğ, İ, Ö, Ş, Ü) alfabetik sırada Z'den sonra gelir (bilinen sınırlama).
