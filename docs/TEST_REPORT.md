# Test raporu — v0.1.0

## Sprint 00-04 ek doğrulaması (2026-12-21)

Ortam aynı (Windows 11 Pro, Node 24, Electron 45.8.2).

| Komut | Sonuç |
| --- | --- |
| `npm run lint` | ✅ 0 hata, 0 uyarı |
| `npm run typecheck` | ✅ 0 hata |
| `npm test` | ✅ **6 dosya, 93 test geçti** (76 önceki + 17 yeni `tests/sales.test.ts`) |
| `npm run build` | ✅ renderer 2,4 MB |
| `powershell -File scripts/e2e/run.ps1` | ✅ **25/25 adım** (önceki 15 + satış akışı 10) |
| `npm run dist:win` | ⏭️ bu sprintte çalıştırılmadı |

`tests/sales.test.ts` kapsamı: satır hesabı ve yuvarlama (iskonto, KDV, ondalık miktar), belge toplamı = satır toplamları; onayda stok çıkışı + cari borç + maliyet + vade; belge numarası sıralılığı ve rollback'te boşa harcanmaması; **yetersiz stokta tüm belgenin geri alınması** ve hatalı satırın bildirilmesi; aynı ürünün iki satırı; tedarikçi/pasif cari/pasif ürün/ondalık kuralı reddi; sıfır tutarlı belge reddi; USD cari (kâr hesaplanmaz, para birimi uyarısı); **risk limiti uyarı ve engel ayarı**; **iptal** (ters kayıtlar, ortalama maliyetin korunması, çift iptal engeli); belgeye bağlı hareketin tek başına iptal edilememesi; silme/değiştirme tetikleyicileri; Türkçe arama ve filtreler; IPC doğrulaması ve dışa aktarma.

`scripts/e2e/sales.js` adımları (gerçek Electron penceresi, önceki iki betiğin verisi üzerinde):

| # | Adım | Sonuç |
| --- | --- | --- |
| 16 | Satış fişleri boş durum | ✅ |
| 17 | Cari + ürün seçimi, 2 × 15,00 + %20 KDV → canlı toplam 36,00 ₺ | ✅ |
| 18 | Kaydet → detay açılır (SF-000001, Onaylı) | ✅ |
| 19 | Ürün stoğu 8 Adet; hareket listesinde fiş bağlantısı | ✅ |
| 20 | Cari bakiye 336,00 ₺ Borçlu | ✅ |
| 21 | Fiş iptali; fiş silinmez | ✅ |
| 22 | İptal sonrası stok 10 Adet | ✅ |
| 23 | İptal sonrası cari bakiye 300,00 ₺ | ✅ |
| 24 | 100 Adet satış → "Yetersiz stok", form açık kalır | ✅ |
| 25 | Listede yalnızca iptal edilmiş tek fiş | ✅ |

Ekran görüntüsü turunda Satış Fişleri ve Yeni Satış Fişi ekranları (koyu tema, 1424 px genişlik) incelendi. Doğrulanmayanlar: satış ekranlarının açık temada ve 1366×768'de görünümü, fiş detayının ekran görüntüsü (metin içeriği e2e ile doğrulandı), çok satırlı (50+) fişte form performansı.

---

## v0.1.0

Tarih: 2026-12-19 · Ortam: Windows 11 Pro (10.0.26300), Node 24.18.0, npm 11.16, Electron 45.8.2.

## 1. Komut sonuçları

| Komut | Sonuç |
| --- | --- |
| `npm install` | ✅ başarılı |
| `npm run lint` | ✅ 0 hata, 0 uyarı |
| `npm run typecheck` | ✅ 0 hata (main + renderer, strict) |
| `npm test` | ✅ **5 dosya, 76 test geçti**, ~0,4 sn |
| `npm run build` | ✅ main 83 kB, preload 1 kB, renderer 2,3 MB (grafik kütüphanesi dahil) |
| `npm run dist:win` | ✅ `release/Onfitek-ERP-Kurulum-0.1.0-x64.exe` (116 MB, imzasız) |
| Paketlenmiş uygulama (`release/win-unpacked`) | ✅ boş veri klasöründe açıldı, 3 migration `resources/migrations` içinden uygulandı, 10 ekran açıldı |
| `npm run dev` | ✅ geliştirme sunucusu (`localhost:5173`) kalktı, Electron açıldı, migration'lar uygulandı (log ile doğrulandı; pencere içeriği üretim derlemesiyle ayrıca incelendi) |
| `npm run dist:mac` | ⚠️ **Çalıştırılmadı** — macOS gerekir. Yapılandırma hazır ama **doğrulanmadı**. |

Kurulum paketinin kendisi (NSIS sihirbazı) çalıştırılıp kurulum/kaldırma denenmedi; yalnızca paket üretildi ve içindeki uygulama (`win-unpacked`) çalıştırıldı.

## 2. Otomatik testler (Vitest)

| Dosya | Test | Kapsam |
| --- | --- | --- |
| `tests/database.test.ts` | 7 | DB ve tablo oluşturma, migration tekrarı, değiştirilmiş migration engeli, hatalı migration rollback, **yeniden açılışta kalıcılık**, transaction/savepoint rollback, SQL enjeksiyonu denemesi |
| `tests/inventory.test.ts` | 31 | Ürün ekleme, **tekrarlanan stok kodu** (boşluklu/küçük harfli), **barkod çakışması**, düzenleme/pasife alma, ürün silme engeli, kategori/marka, **Türkçe aramalar**, sıralama/sayfalama, **giriş/çıkış**, **yetersiz stok**, negatif stok ayarı, **transfer**, **transfer rollback**, transaction rollback (sayaç dahil), **hareket iptali** + çift iptal, değiştirilemezlik tetikleyicileri, sayım düzeltme, ondalık kuralı, tarih filtresi, **ağırlıklı ortalama maliyet** (4 senaryo), kuruş artığı, float kesinliği, taşma koruması, kritik stok, gösterge paneli |
| `tests/accounts.test.ts` | 16 | **Cari oluşturma**, otomatik kod, vergi no / TCKN çakışması, düzenleme, silme engeli, tür listeleri, **Türkçe arama**, **borç/alacak yönü** (müşteri ve tedarikçi sayısal örnekleri), açılış bakiyesi, **tahsilat/ödeme** kuralları, kuruş kesinliği, **para birimlerinin ayrılığı**, DB `CHECK`, **risk limiti**, iptal, **ekstre** |
| `tests/ipc.test.ts` | 10 | Kanal listesi eşitliği, bilinmeyen kanal/`__proto__` reddi, alan bazlı doğrulama hataları, tip/aralık ihlalleri, iş kuralı hata kodları, uçtan uca akış + dışa aktarma, firma/ayar kaydı, audit log |
| `tests/shared.test.ts` | 12 | Para/miktar ayrıştırma-biçimleme, yuvarlama, Türkçe metin katlama, VKN/TCKN/IBAN, şemalar, CSV/XML dışa aktarma ve formül koruması |

İstenen senaryoların karşılığı:

| İstenen senaryo | Test |
| --- | --- |
| Veritabanı oluşturma | `database.test` "veritabanını ve tüm tabloları oluşturur" |
| Migration tekrar çalıştırma | "migration tekrar çalıştırıldığında hiçbir şey uygulamaz" |
| Ürün ekleme | `inventory.test` "ürün ekler; kodu normalleştirir" |
| Tekrarlanan stok kodu / barkod çakışması | "tekrarlanan stok kodunu … reddeder", "barkod çakışmasını reddeder" |
| Stok giriş ve çıkış / yetersiz stok | "giriş ve çıkış bakiyeyi …", "yetersiz stokta çıkışı engeller" |
| Depolar arası transfer / transaction rollback | "depolar arası transfer …", "transfer … geri alınır", "transaction ortasında hata …" |
| Hareket iptali / maliyet hesaplama | "hareket iptali ters hareket …", "hareketli ağırlıklı ortalama maliyet" grubu |
| Cari kayıt, borç-alacak, tahsilat-ödeme | `accounts.test` "cari kart", "borç / alacak yönü ve bakiye" grupları |
| Türkçe karakterli arama | `inventory.test` ve `accounts.test` Türkçe arama testleri |
| Yeniden açıldığında kalıcılık | `database.test` "uygulama yeniden açıldığında veriler kalıcıdır" + gerçek Electron akışı (aşağıda) |

## 3. Gerçek Electron üzerinde uçtan uca akış

`powershell -File scripts/e2e/run.ps1` — üretim derlemesini boş bir veri klasörüyle açar, sayfa içinde betik çalıştırır; ikinci betik uygulama **kapatılıp yeniden açıldıktan sonra** devam eder. **15 adımın 15'i geçti.**

| # | Adım | Sonuç |
| --- | --- | --- |
| 1 | Boş durum ekranı ("Henüz stok kartı yok") | ✅ |
| 2 | ONF-001 / USB Kablosu kaydı, liste yenilenir, diyalog kapanır | ✅ |
| 3 | ` onf-001 ` ile ikinci kayıt reddedilir, anlaşılır mesaj gösterilir | ✅ |
| 4 | Hata sonrası girilen değerler formda korunur | ✅ |
| 5 | `KABLO` araması tek kaydı bulur | ✅ |
| 6 | Boş ürün adı için doğrulama mesajı | ✅ |
| 7 | **Yeniden açılıştan sonra** `kablo` araması kaydı bulur (kalıcılık) | ✅ |
| 8 | Ürün detayı açılır | ✅ |
| 9 | 10 Adet giriş → stok 10 Adet | ✅ |
| 10 | 100 Adet çıkış → "Yetersiz stok", diyalog açık kalır | ✅ |
| 11 | 3 Adet çıkış → stok 7 Adet, ortalama maliyet 12,50 | ✅ |
| 12 | Çıkışı iptal → stok 10 Adet, "İptal edildi" rozeti | ✅ |
| 13 | Müşteri carisi oluşturulur | ✅ |
| 14 | 500 ₺ borç + 200 ₺ tahsilat → bakiye 300,00 ₺ Borçlu | ✅ |
| 15 | Ekstre toplamları 500,00 / 200,00 | ✅ |

## 4. Elle/görsel kontroller

Ekran görüntüsü turuyla (`ONFITEK_SCREENSHOTS`) 10 ekran açılıp incelendi: Ana Sayfa, Stok Kartları, Stok Hareketleri, Kategoriler, Depolar, Cari Kartlar, Müşteriler, Tedarikçiler, Satış ("Yakında"), Ayarlar. Koyu tema (sistem tercihi) ve açık tema görüntülendi; 1366×768 içerik boyutunda Stok Hareketleri görüntülendi (tablo sığar, eylem sütunu için hafif yatay kaydırma olabilir).

## 5. Doğrulanmayan / test edilmeyenler

- macOS paketi ve macOS çalışma zamanı (hiç denenmedi).
- NSIS kurulum sihirbazı ile gerçek kurulum/kaldırma.
- Klavye kısayollarının (Ctrl+K / B / N) gerçek tuş vuruşlarıyla denemesi — olay mantığı yazıldı, otomatik testi yok.
- Dışa aktarma kaydet penceresi (sistem iletişim kutusu) — dosya içeriği testlidir, pencere elle denenmedi; Excel'de açılış denenmedi.
- Yüksek veri hacmi performansı (10 binlerce kayıt) ölçülmedi.
- 1366×768 dışındaki çözünürlükler ve yüksek DPI ölçekleme.
- Ekran okuyucu/erişilebilirlik denetimi yapılmadı (etiketler ve `aria` öznitelikleri temel düzeyde var).
