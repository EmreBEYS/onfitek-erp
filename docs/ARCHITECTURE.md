# Mimari

Onfitek ERP bir **modüler monolit** masaüstü uygulamasıdır: tek Electron uygulaması, tek SQLite dosyası, modüller `src/modules/` altında ayrılmıştır. Çevrimdışı çalışır; merkezi sunucu ve senkronizasyon Sprint 00-11/00-12'de eklenecektir.

## Katmanlar

```mermaid
flowchart TB
  subgraph R["Renderer (Chromium, sandbox) — Presentation"]
    UI["React sayfaları ve bileşenleri<br/>RHF + Zod · TanStack Table · Recharts · Zustand"]
  end
  subgraph P["Preload"]
    BR["contextBridge: window.api<br/>(yalnızca beyaz listedeki kanallar)"]
  end
  subgraph M["Main süreç (Node / Electron)"]
    IPC["IPC dağıtıcı (services/handlers.ts)<br/>kanal doğrulama · Zod girdi doğrulama · hata → Result"]
    APP["Application: modules/*/service.ts, services/*<br/>iş kuralları · transaction · audit"]
    REPO["Infrastructure: modules/*/repository.ts<br/>parametreli SQL"]
    DB["Database: database/connection.ts · migrate.ts"]
    LOG["Logger · Export (CSV / Excel XML)"]
  end
  FILE[("onfitek.db<br/>SQLite (WAL)")]
  SH["Shared: şemalar, tipler, para/miktar, Türkçe metin, doğrulayıcılar"]

  UI -->|"window.api.çağrı()"| BR
  BR -->|"ipcRenderer.invoke('api', kanal, veri)"| IPC
  IPC --> APP --> REPO --> DB --> FILE
  APP --> LOG
  UI -. "tipler + şemalar" .-> SH
  IPC -. "şemalar" .-> SH
```

| Katman | Konum | Sorumluluk |
| --- | --- | --- |
| Presentation | `src/renderer` | Ekranlar, formlar, durumlar. Veritabanını bilmez; yalnızca `window.api` çağırır. |
| IPC | `src/preload`, `src/services/handlers.ts`, `src/shared/contract.ts` | Tek kanal (`api`), kanal beyaz listesi, Zod doğrulama, `Result<T>` dönüşü. |
| Application | `src/modules/*/service.ts`, `src/services` | İş kuralları, transaction sınırları, denetim kaydı. |
| Domain kuralları | `service.ts` içinde + `src/shared` (para, doğrulayıcı) | Negatif stok, ağırlıklı ortalama, iptal, borç/alacak yönü. |
| Infrastructure | `src/modules/*/repository.ts`, `src/services/{logger,export}.ts` | SQL sorguları, dosya ve log. |
| Database | `src/database`, `migrations/` | Bağlantı, transaction, migration. |
| Shared | `src/shared` | Renderer ve main'in paylaştığı saf kod. |

**Modüller arası bağımlılık (Sprint 00-04):** `SalesService`, stok ve cari işlemlerini kendi SQL'iyle değil `InventoryService.createMovement` / `AccountService.addMovement` üzerinden yapar ve hepsini tek transaction'a (savepoint) sarar. Böylece negatif stok, ağırlıklı ortalama maliyet, risk limiti ve numaralandırma kuralları tek yerde kalır. Belgeden doğan hareketler `source_type`/`source_id` taşır ve yalnızca belgenin iptaliyle (`bySource`) ters kayda alınabilir. Satır tutarı hesabı (`src/shared/sales.ts`) renderer önizlemesi ile ortaktır.

## Güvenlik modeli

```mermaid
sequenceDiagram
  participant UI as Renderer (sandbox)
  participant PL as Preload
  participant MN as Main: ipcMain.handle('api')
  participant DS as dispatch()
  participant SV as Service
  participant DB as SQLite
  UI->>PL: window.api['products.create'](girdi)
  PL->>MN: invoke('api', 'products.create', girdi)
  MN->>MN: gönderen = ana pencere mi?
  MN->>DS: dispatch(kanal, girdi)
  DS->>DS: kanal beyaz listede mi? Zod şeması geçerli mi?
  DS->>SV: createProduct(doğrulanmış girdi)
  SV->>DB: BEGIN IMMEDIATE · parametreli SQL · COMMIT
  SV-->>DS: sonuç / AppError
  DS-->>UI: Result { ok, data | error{code,message,fieldErrors} }
```

- `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `webSecurity` açık; dış gezinme ve yeni pencere engellenir.
- Content-Security-Policy `index.html` içinde tanımlıdır (`script-src 'self'`).
- Renderer `fs`, `child_process`, `ipcRenderer` ya da SQL'e erişemez. Preload yalnızca `electron` modülünü yükler (zod preload'a alınmaz; kanal listesi `shared/channels.ts` içindedir ve `tests/ipc.test.ts` şemalarla eşitliğini doğrular).
- Veri dizini kullanıcıya özeldir: `app.getPath('userData')` (`ONFITEK_DATA_DIR` ile geçersiz kılınabilir).
- Beklenmeyen hata ayrıntısı yalnızca log dosyasına yazılır.

## Hesaplama ilkeleri

- **Para** = kuruş (`INTEGER`), **miktar** = binde bir (`INTEGER`). Ondalık dönüşüm string tabanlıdır; yuvarlama BigInt ile "yarıdan yukarı"dır (`shared/money.ts`).
- **Stok bakiyesi** hareketlerden türetilir: `v_stock_effects` görünümü her hareketi depo bazında işaretli etkiye çevirir (transfer = kaynakta −, hedefte +).
- **Hareketli ağırlıklı ortalama:** her hareket `total_cost_minor` saklar. Ürün değeri = Σ işaretli tutar, ortalama = değer / miktar. Çıkış, o anki ortalamayla değerlenir; tüm stok çıkarken artık kuruş kalmaması için kalan değerin tamamı tüketilir. İptal, orijinal hareketin maliyetini kopyalar.
- **Cari bakiye** = Σ borç − Σ alacak (cari kendi para biriminde).
- **İptal** = ters hareket (`reversal_of`, `UNIQUE`); orijinal hareket değişmez. Çift iptal hem serviste hem veritabanı kısıtıyla engellenir.
- **Türkçe arama:** `foldTr` metni küçük harfe çevirip Türkçe harfleri ASCII'ye indirger; katlanmış sütunlar (`search_text`, `name_key`) üzerinde `LIKE` ile aranır.

## Kararlar

| Karar | Gerekçe |
| --- | --- |
| `node:sqlite` (Electron 45 / Node 24 ile gelir) | Yerel (native) derleme gerektirmez; Windows ve macOS paketleme sade kalır; vitest ile aynı sürücü test edilir. Dezavantaj: Node'da "experimental" etiketli. Sürücü `Db` sarmalayıcısı arkasındadır, değiştirmek tek dosyadır. |
| **Drizzle ORM kullanılmadı** | Şema SQL migration dosyalarıyla yönetiliyor; `node:sqlite` için Drizzle ek uyarlama gerektirir ve bu sprintlerde değer katmazdı ("gereksiz bağımlılık ekleme"). PostgreSQL geçişinde (00-11) yeniden değerlendirilecek. |
| **shadcn/ui bileşenleri kopyalanmadı** | Radix bağımlılıkları eklememek için aynı görsel dil Tailwind ile elle yazılmış bileşenlerle (`components/ui.tsx`) uygulandı. |
| TanStack Table **v8** | v9 henüz yeni; v8 kararlı ve iyi bilinen API. Sıralama/sayfalama sunucuda (`manualSorting`). |
| Excel = SpreadsheetML (`.xml`) | `.xlsx` için zip kütüphanesi gerekirdi. Excel `.xml` dosyasını uyarısız açar; CSV ayrıca sunulur. |
| Tek IPC kanalı + kanal adı | Yeni uç nokta eklemek tek sözleşme dosyasına bağlıdır; bilinmeyen kanal reddedilir. |
| Migration dosyaları çalışma zamanında okunur | Bundler'dan bağımsız (`tsx`, vitest, Electron aynı yükleyiciyi kullanır); pakette `resources/migrations` altına kopyalanır. |

## Gelecek: senkronizasyon ve PostgreSQL

Tüm tablolar UUID birincil anahtar ve UTC zaman damgası kullanır; hareketler değiştirilemez; silme yoktur (pasifleştirme). Bu, değişiklik günlüğü tabanlı senkronizasyona (Sprint 00-12) uygundur. `audit_logs` temel işlemleri kaydeder. PostgreSQL eşlemesi: `TEXT` UUID → `uuid`, ISO metin → `timestamptz`, kuruş/milli `INTEGER` → `bigint`, `CHECK` kısıtları aynen taşınabilir.
