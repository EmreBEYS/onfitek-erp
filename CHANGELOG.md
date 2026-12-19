# Değişiklik günlüğü

Biçim [Keep a Changelog](https://keepachangelog.com/tr/1.1.0/) esaslıdır.

## [0.1.0] — 2026-12-19

İlk sürüm: Aşama 1 (Sprint 00-01 → 00-03).

### Eklendi — Sprint 00-01 (çekirdek)
- Electron + React 19 + TypeScript (strict) + Vite + Tailwind CSS 4 proje iskeleti.
- `node:sqlite` ile SQLite bağlantısı (yerel derleme gerektirmez), WAL, `foreign_keys=ON`.
- Checksum denetimli, transaction içinde çalışan sürümlü SQL migration altyapısı.
- Repository/service katmanları; iç içe transaction (savepoint) desteği.
- `contextIsolation` açık, `nodeIntegration` kapalı, `sandbox` açık; Zod ile doğrulanan, tip güvenli tek kanallı IPC.
- Merkezi hata yönetimi (`AppError` → `Result`), günlük dosyalı logger, yakalanmayan hata kaydı.
- Ana yerleşim: koyu lacivert daraltılabilir menü, üst çubuk, genel arama, breadcrumb, açık/koyu/sistem teması, toast, boş/yükleniyor/hata durumları, klavye kısayolları (Ctrl+K, Ctrl+B, Ctrl+N, Esc).
- Ayarlar: firma bilgileri, tema, negatif stok kuralı, sürüm/ortam bilgisi.
- Ana Sayfa: gerçek veriden hesaplanan göstergeler, kritik stok listesi, son hareketler, giriş/çıkış grafiği.

### Eklendi — Sprint 00-02 (stok)
- Stok kartı (otomatik kod, benzersiz barkod, KDV, para birimi, min/maks stok), kategori/marka/birim/depo yönetimi.
- Açılış, giriş, çıkış, depolar arası transfer, sayım düzeltme hareketleri; hareket numarası; tarih/tür/depo filtreleri.
- Ters hareketle iptal (çift iptal engeli), negatif stok engeli (ayarla açılabilir), atomik transaction'lar.
- Hareketli ağırlıklı ortalama maliyet; tüm para/miktar hesapları tam sayı.
- Türkçe harf duyarlı arama, sunucu taraflı sıralama ve sayfalama, kritik stok.
- Excel (XML tablosu) ve CSV dışa aktarma (formül enjeksiyonuna karşı korumalı).

### Eklendi — Sprint 00-03 (cari)
- Cari kart (müşteri / tedarikçi / ikisi), bireysel-kurumsal, VKN / TCKN / IBAN sağlama basamağı doğrulaması.
- Açılış bakiyesi, borç/alacak kaydı, tahsilat, ödeme, hareket iptali; bakiye = Σ borç − Σ alacak.
- Risk limiti uyarısı, cari hesap ekstresi (devir bakiyesi + yürüyen bakiye), müşteri/tedarikçi listeleri, dışa aktarma.
- Para birimleri ayrı izlenir, birbirine eklenmez.

### Araçlar
- `npm run seed` ile isteğe bağlı demo verisi; `scripts/e2e/run.ps1` ile gerçek Electron üzerinde uçtan uca akış testi.
- electron-builder: Windows NSIS paketi (doğrulandı); macOS DMG yapılandırması (**Windows'ta doğrulanmadı**).
