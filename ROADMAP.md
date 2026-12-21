# Yol haritası

Durum: ✅ tamamlandı · 🔜 sıradaki · ⏳ planlandı

| Sprint | Hedef | Durum |
| --- | --- | --- |
| 00-01 | Çekirdek mimari ve Ana Sayfa (Electron, React, SQLite, migration, güvenli IPC, tema, layout, ayarlar) | ✅ |
| 00-02 | Stok yönetimi (stok kartı, kategori/marka/birim/depo, hareketler, iptal, ağırlıklı ortalama maliyet, dışa aktarma) | ✅ |
| 00-03 | Müşteri ve tedarikçi yönetimi (cari kart, borç/alacak, tahsilat/ödeme, ekstre, risk limiti) | ✅ |
| 00-04 | Satış yönetimi — satış belgesi ile stok çıkışı ve cari borç kaydını tek transaction'da oluşturma; iptalde ters kayıtlar ([rapor](docs/sprints/00-04.md)) | ✅ |
| 00-05 | **Satın alma yönetimi** — alış belgesi ile stok girişi ve cari alacak kaydı | 🔜 |
| 00-06 | Kasa ve banka yönetimi — tahsilat/ödemenin kasa-banka hesaplarına bağlanması | ⏳ |
| 00-07 | Teklif ve sipariş yönetimi | ⏳ |
| 00-08 | Fatura yönetimi | ⏳ |
| 00-09 | Raporlama ve analiz | ⏳ |
| 00-10 | Kullanıcı ve yetkilendirme | ⏳ |
| 00-11 | PostgreSQL merkezi sunucu (NestJS + REST API) | ⏳ |
| 00-12 | Offline/online senkronizasyon | ⏳ |
| 00-13 | Yedekleme ve geri yükleme | ⏳ |
| 00-14 | Audit log ve güvenlik | ⏳ |
| 00-15 | Performans optimizasyonu | ⏳ |
| 00-16 | Windows ve macOS paketleme (imzalama, simge, otomatik güncelleme) | ⏳ |
| 00-17 | Final testleri ve v1.0.0 | ⏳ |

Sprint 00-04 raporu: [docs/sprints/00-04.md](docs/sprints/00-04.md). Sprint 00-05, satış modülündeki belge → hareket desenini (kaynak belge referansı, belge iptaliyle ters kayıt) aynen kullanabilir.

## Mimari kararlar (sprintler arası)

- Veri modeli baştan senkronizasyona uygun: UUID anahtarlar, UTC zaman damgaları, değiştirilemez hareketler, `reversal_of` ile iptal, `audit_logs`. PostgreSQL'e geçişte tip eşlemesi: `TEXT` UUID → `uuid`, ISO metin → `timestamptz`, kuruş/milli `INTEGER` → `bigint`.
- Drizzle ORM şimdilik kullanılmıyor (bkz. [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#kararlar)); Sprint 00-11'de PostgreSQL için yeniden değerlendirilecek.
