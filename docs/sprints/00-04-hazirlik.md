# Sprint 00-04 (Satış yönetimi) — teknik hazırlık raporu

Hazırlayan: Aşama 1 sonu · Hedef: satış belgesi oluşturduğunda **stok çıkışı ve cari borç kaydının tek transaction'da** oluşması, iptalde ters kayıtların birlikte üretilmesi (README yol haritasındaki gösterilebilir sonuç).

## 1. Mevcut altyapının sağladıkları

| İhtiyaç | Hazır olan | Not |
| --- | --- | --- |
| Atomik çok adımlı işlem | `Db.transaction()` iç içe savepoint destekler | Satış servisi, `InventoryService.createMovement` ve `AccountService.addMovement`'ı kendi transaction'ında çağırabilir; herhangi biri hata verirse hepsi geri alınır (transfer testindeki desenle aynı) |
| Stok çıkışı + ortalama maliyet | `createMovement({type:'out'})` maliyeti otomatik hesaplar | Satış satırı maliyeti (kâr marjı) buradan okunabilir |
| Çift iptal koruması | `reversal_of UNIQUE` | Satış iptali = her satırın stok çıkışı + cari kaydı için mevcut `cancelMovement` çağrıları |
| Cari borç kaydı | `addMovement({type:'debit'})` + risk uyarısı | Uyarı satış ekranında gösterilebilir; engelleme politikası karar bekliyor |
| Numaralandırma | `nextNumber(db, 'sequence', 'PREFIX')` | `SB-000001` gibi belge numarası için yeterli |
| IPC / doğrulama deseni | `schemas.ts` + `contract.ts` + `channels.ts` + `handlers.ts` | Yeni kanallar aynı kalıpla eklenir |
| Tablo/sayfa bileşenleri | `DataTable`, `Dialog`, `Field`, `ScaledInput`, `ProductPicker`, `ExportMenu` | Satır düzenleyicisi dışında yeni bileşen az |

## 2. Eksikler / yapılacak işler

1. **Migration `0004_sales.sql`:**
   - `sales_documents` (`id`, `document_no UK`, `account_id FK`, `status` taslak/onaylı/iptal, `document_date`, `due_date`, `currency`, `subtotal_minor`, `vat_total_minor`, `total_minor`, `notes`, `reversal`/`cancelled_at`, `created_at`, `updated_at`).
   - `sales_lines` (`document_id FK`, `product_id FK`, `warehouse_id FK`, `quantity_milli`, `unit_price_minor`, `discount_rate`, `vat_rate`, `line_net_minor`, `line_vat_minor`, `line_total_minor`, `unit_cost_minor` (maliyet anlık görüntüsü), `stock_movement_id FK`).
   - `account_movements` ve `stock_movements` için **kaynak belge referansı** (`source_type`, `source_id`) — `ALTER TABLE ADD COLUMN` yeterli (güncelleme tetikleyicisi yalnızca UPDATE'i engeller). Ekstrede belge numarası göstermek ve belge→hareket izlenebilirliği için gerekli.
2. **Modül:** `src/modules/sales/{repository,service}.ts`; `SalesService.confirm()` tek transaction: belge + satırlar → her satır için stok çıkışı → toplam için cari borç (vade = belge tarihi + `payment_term_days`) → belge `onaylı`.
3. **KDV ve yuvarlama kuralı** (karar gerekli, bkz. §4): satır bazında mı belge bazında mı yuvarlanacak. Öneri: satır bazında `roundDiv`, toplam = satır toplamlarının toplamı (kuruş farkı olmaz). `shared/money.ts`'e `applyRate()` yardımcı fonksiyonu eklenecek.
4. **İptal:** `SalesService.cancel()`: tüm satır stok çıkışlarını ve cari kaydını iptal eder (hepsi tek transaction); belge `iptal` olur, silinmez.
5. **UI:** Satış listesi, yeni satış formu (cari seçici + satır düzenleyici + toplamlar), detay/iptal; `ProductPicker` birim fiyatı ve KDV'yi ürün kartından önerir. Cari seçici için `ProductPicker`'ın genelleştirilmesi (`EntityPicker`).
6. **Testler:** onay (stok + cari tutarlılığı), yetersiz stokta tüm belgenin geri alınması, KDV/iskonto yuvarlama, iptal (çift iptal dahil), risk limiti uyarısı, farklı para birimi reddi/kuralı, belge numarası sıralılığı, dışa aktarma.
7. **Dokümantasyon:** `docs/sprints/00-04.md`, ER diyagramı güncellemesi, kullanım kılavuzu "Satış" bölümü, ROADMAP/CHANGELOG/PROGRESS.

## 3. Teknik riskler

| Risk | Etki | Önlem |
| --- | --- | --- |
| Sıralı kayıt sırasına bağlı maliyet | Geriye dönük tarihli satış maliyeti etkilemez | Belge tarihi serbest, maliyet "kayıt anı ortalaması" olarak belgelenir; kâr raporu (00-09) bunu bilmeli |
| Çok satırlı belgede aynı ürünün birden fazla satırı ve yetersiz stok | Satır satır kontrol sonuncuda hata verebilir | Hepsi aynı transaction'da; hata mesajı hangi satırın yetersiz olduğunu içermeli |
| Para birimi uyuşmazlığı: ürün fiyatı USD, cari TRY | Yanlış tutar | 00-04'te kur yok: belge para birimi = cari para birimi; ürün para birimi farklıysa fiyat elle girilir ve uyarı gösterilir (karar §4) |
| Renderer bundle boyutu (2,3 MB, Recharts) | Açılış süresi | Rapor sayfaları için `React.lazy` ile ayırma (00-09'a kadar zorunlu değil) |
| `node:sqlite` "experimental" | Gelecekte API değişikliği | `Db` sarmalayıcısı tek yer; Node/Electron yükseltmelerinde test paketi uyarır |
| Test altyapısı yalnızca Node tarafında | UI regresyonu | `scripts/e2e/run.ps1` betikleri satış akışıyla genişletilmeli; Playwright (Electron) eklemek 00-04'te değerlendirilebilir |

## 4. Başlamadan önce verilmesi gereken kararlar

1. **Belge durumları:** yalnızca "onaylı/iptal" mı, yoksa "taslak" da olsun mu (teklif/sipariş 00-07'de geliyor)? Öneri: 00-04'te taslak yok; belge doğrudan onaylanır.
2. **Risk limiti aşımında** satış engellensin mi yoksa yalnızca uyarı mı? (Şu an cari hareketlerde uyarı.) Öneri: ayar (`block_on_risk_limit`, varsayılan uyarı).
3. **KDV hesabı:** satış fiyatı KDV dahil mi hariç mi girilir? Öneri: hariç; ekranda dahil toplam gösterilir.
4. **İskonto:** satır yüzdesi yeterli mi, belge iskontosu da gerekli mi?
5. **Kur:** farklı para birimli satış 00-04'ün kapsamında mı? Öneri: hayır, belge para birimi cariyle aynı olsun; kur yönetimi ayrı sprint.
6. **Vade:** belge vadesi cari `payment_term_days`'ten otomatik, elle değiştirilebilir mi?
7. **Satış belgesi başlığı** ("Satış Fişi" / "Fatura"): resmî fatura 00-08'de; 00-04 belgesi mali belge değildir ve öyle etiketlenmelidir.

## 5. Tahmini iş kırılımı

| Parça | Süre (kabaca) |
| --- | --- |
| Migration + repository + KDV yardımcıları + testler | 1 gün |
| `SalesService` (onay, iptal) + IPC + testler | 1 gün |
| UI (liste, form, detay) | 1,5 gün |
| E2E betiği, doküman, düzeltmeler | 0,5 gün |

## 6. Başlangıç komutları

```powershell
git checkout -b sprint/00-04-satis
npm install
npm run lint; npm run typecheck; npm test       # temiz başlangıç: 76 test geçmeli
```
