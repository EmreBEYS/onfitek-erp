# Onfitek ERP geliştirme yönergeleri

Türkçe iletişim kur. Önce README.md, PROGRESS.md, `git status` ve mevcut kaynakları incele. Kullanıcının değişikliklerini koru. İstenmedikçe commit, push veya yayın yapma. Depo herkese açık olduğundan gerçek müşteri bilgisi, anahtar veya veritabanı ekleme. Demo verisi yalnızca isteğe bağlı `npm run seed` ile oluşturulur.

## Kapsam kuralı

Her görevde yalnızca istenen sprint(ler) uygulanır; kapsam [ROADMAP.md](ROADMAP.md) içindeki sprint tanımlarından alınır. Tamamlanan sprintler: **00-01, 00-02, 00-03** (v0.1.0). Bir sprintte olmayan modül için önceden kod yazma. Çalışmayan özelliği tamamlandı olarak gösterme; doğrulanamayan adımı (ör. macOS paketi) açıkça belirt.

## Mimari kurallar (bozma)

- **Katmanlar:** `src/main` (Electron kabuğu) · `src/preload` (yalnızca `contextBridge`) · `src/renderer` (React UI) · `src/modules/<modül>` (repository.ts = SQL, service.ts = iş kuralları) · `src/services` (uygulama servisleri, IPC dağıtıcı, logger, export) · `src/database` (bağlantı + migration) · `src/shared` (renderer ile main'in paylaştığı saf kod).
- **Güvenlik:** `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`. Renderer SQL çalıştıramaz, dosya sistemine erişemez. Yeni bir yetenek = `src/shared/schemas.ts` + `src/shared/contract.ts` + `src/shared/channels.ts` içine yeni kanal + `src/services/handlers.ts` işleyicisi. Preload `zod` içe aktarmamalı (sandbox'ta yüklenmez; `channels.ts` bu yüzden ayrı).
- **SQL:** her zaman parametreli (`?`). Dinamik yalnızca sabit listeden gelen tablo/sütun adı olabilir.
- **Para:** tam sayı en küçük birim (kuruş), miktar tam sayı binde bir (milli). Float kullanma. Dönüşüm `src/shared/money.ts`.
- **Zaman:** UTC ISO-8601 metin. Kimlik: UUID metin.
- **Silme yok:** hareketli kayıtlar silinmez; stok/cari hareketleri değiştirilmez (DB tetikleyicileri). İptal = ters hareket (`reversal_of` UNIQUE).
- **Bakiye türetilir:** stok bakiyesi `v_stock_effects` görünümünden, cari bakiye `Σ borç − Σ alacak` olarak hareketlerden hesaplanır; saklanan toplam yoktur.
- **Cari yönü:** Borç = cari bize borçlanır (bakiye artar); Alacak = bakiye azalır. Bakiye > 0 "Borçlu", < 0 "Alacaklı". Para birimleri asla toplanmaz.
- **Türkçe arama:** `foldTr` ile katlanmış `search_text` / `name_key` sütunları üzerinden `LIKE`. SQLite'ın `LIKE`'ına Türkçe harf için güvenme.
- **Migration:** `migrations/NNNN_ad.sql`. Uygulanmış bir migration dosyasını değiştirme (checksum kontrolü durdurur); yeni dosya ekle.
- **Hata modeli:** beklenen iş kuralı hatası `AppError(code, mesaj, alanHataları)`; IPC bunu `Result` olarak döndürür. Beklenmeyen hata loglanır, renderer'a ayrıntı sızmaz.

## Çalışma düzeni

1. `npm install` · `npm run dev` · `npm run lint` · `npm run typecheck` · `npm test` · `npm run build` · `npm run dist:win`.
2. Her değişiklikten sonra lint + typecheck + test çalıştır; arayüz değiştiyse `npm run build` ve `powershell -File scripts/e2e/run.ps1` (gerçek Electron akışı) ile doğrula. Ekran görüntüsü turu: `ONFITEK_SCREENSHOTS=<klasör>` ile `npx electron .`.
3. Sonunda değişen dosyaları, test sonuçlarını, çalıştırma komutlarını ve açık sorunları Türkçe raporla; PROGRESS.md, CHANGELOG.md ve ilgili docs/ dosyalarını güncel tut.

Merkezi PostgreSQL bağlantısı ileride sunucu API'si üzerinden yapılacak (Sprint 00-11/00-12). Bu aşamada sunucu, oturum, senkronizasyon veya mali belge kodu ekleme.
