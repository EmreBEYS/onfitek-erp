# İlerleme durumu

Son güncelleme: 2026-12-19 · Sürüm: **v0.1.0** · Aşama 1 (Sprint 00-01 → 00-03) tamamlandı.

| Sprint | Durum | Rapor |
| --- | --- | --- |
| 00-01 Core Architecture & Dashboard | ✅ | [docs/sprints/00-01.md](docs/sprints/00-01.md) |
| 00-02 Inventory Management | ✅ | [docs/sprints/00-02.md](docs/sprints/00-02.md) |
| 00-03 Customer & Supplier Management | ✅ | [docs/sprints/00-03.md](docs/sprints/00-03.md) |
| 00-04 Satış yönetimi | 🔜 hazırlık raporu hazır | [docs/sprints/00-04-hazirlik.md](docs/sprints/00-04-hazirlik.md) |

## Kalite kapıları (v0.1.0)

lint ✅ · typecheck ✅ · 76 birim/entegrasyon testi ✅ · gerçek Electron uçtan uca akış 15/15 ✅ · build ✅ · Windows kurulum paketi üretildi ✅ · macOS paketi ⚠️ doğrulanmadı. Ayrıntı: [docs/TEST_REPORT.md](docs/TEST_REPORT.md).

## Tamamlanan özellikler

Çekirdek (SQLite + migration, güvenli IPC, log, tema, layout, ayarlar, dashboard) · Stok (kart, kategori/marka/birim/depo, 5 hareket türü, iptal, ağırlıklı ortalama maliyet, kritik stok, dışa aktarma) · Cari (kart, açılış, borç/alacak/tahsilat/ödeme, iptal, risk limiti, ekstre, dışa aktarma). Tam liste: [CHANGELOG.md](CHANGELOG.md).

## Eksikler ve bilinen sorunlar

**Kapsam dışı / henüz yok (planlı):** satış, satın alma, kasa-banka, teklif-sipariş, fatura, raporlar, kullanıcı girişi ve yetki, PostgreSQL/senkronizasyon, yedekleme/geri yükleme (yol haritasına bakın).

**Bilinen sınırlamalar:**
1. **macOS paketi doğrulanmadı** (Windows'ta derlenemez); `electron-builder.yml`'deki `mac` bölümü denenmemiştir.
2. Windows paketi **imzasız** ve **varsayılan Electron simgesini** kullanıyor; NSIS kurulum/kaldırma sihirbazı elle denenmedi (paket içindeki uygulama çalıştırıldı).
3. "Excel" dışa aktarma gerçek `.xlsx` değil, Excel'in açtığı **SpreadsheetML (`.xml`)**; Excel'de açma elle denenmedi. CSV ayrıca mevcut.
4. **Drizzle ORM ve shadcn/ui kullanılmadı** (gerekçeler: [ARCHITECTURE.md](docs/ARCHITECTURE.md#kararlar)); istenen teknoloji listesinden bilinçli sapmadır.
5. Sıralama `NOCASE` olduğundan Türkçe harfler (Ç, Ğ, İ, Ö, Ş, Ü) alfabetik sırada Z'den sonra gelir. Arama etkilenmez.
6. Maliyet kayıt sırasına göre hesaplanır; geriye dönük tarihli hareket maliyeti yeniden hesaplamaz.
7. Stok maliyeti ana para birimindedir (kur dönüşümü yok); farklı para birimli ürünlerde giriş maliyeti elle girilir.
8. Uygulama tek kullanıcılıdır; "Yerel kullanıcı" profil alanı yer tutucudur (Sprint 00-10).
9. Ana Sayfa grafiği miktar değil **maliyet tutarı** gösterir (birimler toplanamadığı için).
10. Renderer paketi tek parça (2,3 MB); kod bölme yapılmadı.
11. Klavye kısayolları (Ctrl+K/B/N) otomatik test edilmedi; yüksek veri hacminde performans ölçülmedi; erişilebilirlik denetimi yapılmadı.
12. Otomatik yedekleme yok; veriler tek SQLite dosyasındadır (`%APPDATA%\onfitek-erp`).

## Sonraki adım

Sprint 00-04 — [hazırlık raporundaki](docs/sprints/00-04-hazirlik.md) 7 karar sorusunun yanıtlanması, ardından uygulama.
