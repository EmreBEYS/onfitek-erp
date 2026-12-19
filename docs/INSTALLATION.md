# Kurulum

## Geliştirici kurulumu

Gereksinimler: **Node.js 22.13 veya üstü** (geliştirmede 24.x), npm, Git. Yerel derleme aracı (Visual Studio Build Tools, Xcode) **gerekmez**; SQLite sürücüsü Electron/Node ile birlikte gelir.

```powershell
git clone https://github.com/EmreBEYS/onfitek-erp.git
cd onfitek-erp
npm install
npm run dev
```

`npm install` sırasında npm "allow-scripts" uyarısı verebilir (`electron-winstaller`, `esbuild`); Electron ikilisi ilk çalıştırmada indirilir. İnternet yalnızca kurulum/paketleme sırasında gerekir, uygulama çalışırken gerekmez.

| Komut | Açıklama |
| --- | --- |
| `npm run dev` | Geliştirme modu (sıcak yenileme) |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript strict (main + renderer) |
| `npm test` | Vitest birim ve entegrasyon testleri |
| `npm run build` | Üretim derlemesi (`out/`) |
| `npm run start` | Derlenmiş uygulamayı önizle |
| `npm run dist:win` | Windows NSIS kurulum paketi (`release/`) |
| `npm run dist:mac` | macOS DMG — **yalnızca macOS'ta** çalıştırın |
| `npm run seed` | İsteğe bağlı demo verisi (bkz. aşağısı) |
| `powershell -File scripts/e2e/run.ps1` | Gerçek Electron üzerinde uçtan uca akış (önce `npm run build`) |

## Veri konumu

| Platform | Klasör |
| --- | --- |
| Windows | `%APPDATA%\onfitek-erp\` (`onfitek.db`, `logs\`) |
| macOS | `~/Library/Application Support/onfitek-erp/` |

`ONFITEK_DATA_DIR` ortam değişkeni klasörü değiştirir (test ve deneme için). Yedek almak için uygulamayı kapatıp `onfitek.db` (ve varsa `-wal`/`-shm`) dosyalarını kopyalayın; otomatik yedekleme Sprint 00-13'tedir.

## Demo verisi (isteğe bağlı)

```powershell
npm run seed                      # varsayılan veri klasörü
npm run seed -- --db C:\temp\demo\onfitek.db   # ayrı bir veritabanı
```

Komut uydurma ürün, cari ve hareketler ekler. Veritabanında zaten stok kartı varsa hiçbir şey eklemez. Uygulama kendiliğinden demo verisi yüklemez.

## Windows kurulum paketi

```powershell
npm run dist:win
```

Çıktı: `release\Onfitek-ERP-Kurulum-0.1.0-x64.exe` (NSIS, kullanıcı başına kurulum, kurulum dizini seçilebilir, Türkçe). Notlar:

- Paket **imzasızdır**; Windows SmartScreen "bilinmeyen yayıncı" uyarısı gösterebilir. İmzalama Sprint 00-16'dadır.
- Varsayılan Electron simgesi kullanılır (özel simge henüz eklenmedi).
- Kaldırma, kullanıcı verisini (`%APPDATA%\onfitek-erp`) silmez.

## macOS

`electron-builder.yml` içindeki `mac` bölümü (DMG, x64 + arm64) hazırdır, ancak **Windows üzerinde doğrulanamadığı için denenmemiştir**. macOS'ta `npm install && npm run dist:mac` ile denenmelidir; imzasız uygulama Gatekeeper uyarısı verecektir (imzalama/noter onayı Sprint 00-16).

## Sorun giderme

- **Beyaz/boş pencere:** `npm run build` sonrası `npm run start`; hâlâ boşsa `logs\app-*.log` dosyasına bakın.
- **"Veritabanı açılamadı":** dosya başka bir süreç tarafından kilitli olabilir (uygulama tek kopya çalışır) ya da migration dosyası değiştirilmiştir; ileti log'a yazılır.
- **`node:sqlite` ExperimentalWarning:** beklenen bir Node uyarısıdır, işlevi etkilemez.
