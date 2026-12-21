# Onfitek ERP

Windows ve macOS için, internet bağlantısı olmadan çalışabilen Türkçe masaüstü ERP uygulaması. Küçük ve orta ölçekli işletmelerin stok, cari hesap ve (ilerleyen sprintlerde) satış, satın alma, ön muhasebe ve raporlama süreçlerini yönetmesi hedeflenir.

- **Sürüm:** v0.1.0 (Aşama 1: Sprint 00-01 → 00-03) + Sprint 00-04 satış yönetimi (yayımlanmadı)
- **Geliştirici:** Yunus Emre KUL · [GitHub](https://github.com/EmreBEYS/onfitek-erp)
- **Durum:** [PROGRESS.md](PROGRESS.md) · **Yol haritası:** [ROADMAP.md](ROADMAP.md) · **Değişiklikler:** [CHANGELOG.md](CHANGELOG.md)

## Neler var (v0.1.0)

| Modül | Özellikler |
| --- | --- |
| Çekirdek | Electron + React + TypeScript (strict), SQLite, sürümlü migration, güvenli IPC, merkezi hata yönetimi, dosyaya loglama, açık/koyu tema, daraltılabilir menü, global arama (Ctrl+K), breadcrumb, toast bildirimleri, klavye kısayolları |
| Ana Sayfa | Ürün/müşteri/tedarikçi sayıları, kritik stok, toplam stok maliyeti, son hareketler, giriş-çıkış grafiği (tümü veritabanından hesaplanır, boşken boş durum gösterir) |
| Stok Yönetimi | Stok kartları (otomatik kod, benzersiz barkod, arama, filtre, sıralama, sayfalama), kategori / marka / birim / depo yönetimi, açılış-giriş-çıkış-transfer-sayım hareketleri, hareket iptali (ters kayıt), hareketli ağırlıklı ortalama maliyet, kritik stok, Excel/CSV dışa aktarma |
| Cari Yönetimi | Müşteri / tedarikçi / ikisi birden kartları, VKN-TCKN-IBAN doğrulama, açılış bakiyesi, borç-alacak-tahsilat-ödeme, risk limiti uyarısı, hareket iptali, cari hesap ekstresi, Excel/CSV dışa aktarma |
| Satış Yönetimi (00-04) | Satış fişi: tek transaction'da stok çıkışı + cari borç, KDV hariç fiyat, satır iskontosu, otomatik vade, risk limiti uyarı/engel, fiş iptali (ters kayıtlar), liste/detay, maliyet ve brüt kâr, Excel/CSV dışa aktarma. Mali belge (fatura) değildir |
| Ayarlar | Firma bilgileri, tema, negatif stok kuralı, risk limitinde satış engeli, uygulama/sürüm bilgisi |

Satın Alma, Finans ve Raporlar menüde **"Yakında"** olarak işaretlidir; henüz geliştirilmemiştir.

## Hızlı başlangıç

Gereksinimler: Node.js 22.13+ (geliştirmede 24 kullanıldı), npm, Git. Ayrıntı: [docs/INSTALLATION.md](docs/INSTALLATION.md).

```powershell
npm install
npm run dev          # geliştirme modunda uygulamayı açar
npm run lint
npm run typecheck
npm test
npm run build
npm run dist:win     # release/ altında Windows kurulum paketi
```

İsteğe bağlı demo verisi (uydurma firma ve ürünler; uygulama kendiliğinden yüklemez):

```powershell
npm run seed
```

Veriler `%APPDATA%\onfitek-erp\onfitek.db` dosyasında tutulur (macOS: `~/Library/Application Support/onfitek-erp`).

## İlk demo

İnternet kapalıyken **ONF-001** kodlu *USB Kablosu* ürününü *Adet* birimiyle kaydedin. Aynı kodu (`onf-001` ya da ` ONF-001 ` biçiminde) tekrar girmeyi deneyin: kayıt reddedilir ve girdiğiniz değerler korunur. Uygulamayı kapatıp yeniden açın, arama kutusuna `kablo` yazın: tek kayıt bulunur. Bu akış gerçek Electron penceresinde otomatik olarak doğrulanır (`powershell -File scripts/e2e/run.ps1`).

## Mimari özeti

Modüler monolit. Katmanlar: **Presentation** (React) → **IPC** (tipli `window.api`, Zod doğrulama) → **Application** (servisler) → **Domain kuralları** → **Infrastructure/Database** (SQLite). Renderer veritabanına doğrudan erişemez. Ayrıntı: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), veri modeli: [docs/DATABASE.md](docs/DATABASE.md).

## Dokümanlar

[Kurulum](docs/INSTALLATION.md) · [Kullanım kılavuzu](docs/USER_GUIDE.md) · [Mimari](docs/ARCHITECTURE.md) · [Veritabanı](docs/DATABASE.md) · [Test raporu](docs/TEST_REPORT.md) · Sprint raporları: [00-01](docs/sprints/00-01.md), [00-02](docs/sprints/00-02.md), [00-03](docs/sprints/00-03.md), [00-04](docs/sprints/00-04.md) ([hazırlık](docs/sprints/00-04-hazirlik.md))

## Bilinen sınırlamalar

[PROGRESS.md](PROGRESS.md) içinde "Eksikler ve bilinen sorunlar" başlığına bakın. Önemlileri: macOS paketi Windows'ta doğrulanmadı, kurulum paketi imzasız ve varsayılan Electron simgesini kullanıyor, kullanıcı girişi/yetkilendirme henüz yok.
