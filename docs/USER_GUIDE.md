# Kullanım kılavuzu

## Genel arayüz

- **Sol menü:** Ana Sayfa, Stok Yönetimi, Cari Yönetimi, Satış / Satın Alma / Finans / Raporlar (*Yakında*), Ayarlar. Alttaki düğmeyle ya da **Ctrl+B** ile daraltılır.
- **Üst çubuk:** konum yolu (breadcrumb), **genel arama** (**Ctrl+K**; stok kartı ve cari bulur, Enter stok kartı aramasına götürür), tema düğmesi (açık → koyu → sistem), firma adı.
- **Kısayollar:** `Ctrl+K` arama · `Ctrl+B` menü · `Ctrl+N` bulunulan sayfada yeni kayıt · `Esc` pencereyi kapat.
- **Biçimler:** tarih `19.12.2026`, para `1.234,56 ₺`, miktar `1,5`. Sayı girerken `1234,56` ya da `1.234,56` yazılabilir.

## İlk kurulum

1. **Ayarlar → Firma bilgileri**'ni doldurup kaydedin (en az firma unvanı).
2. **Stok Yönetimi → Depolar**'da "Merkez Depo" hazırdır; gerekirse depo ekleyin.
3. Kategori, marka ve birimleri tanımlayın (Adet, Kg, Metre, Litre, Koli hazırdır).

## Stok yönetimi

**Stok kartı oluşturma:** *Stok Kartları → Yeni stok kartı*. Kod boş bırakılırsa `STK-000001` biçiminde üretilir. Kod; boşluklar silinip ASCII harfler büyütülerek saklanır (`onf-001` → `ONF-001`) ve benzersizdir. Barkod doluysa benzersiz olmalıdır. Birim ve ad zorunludur. Hareketi olan bir ürünün birimi değiştirilemez.

**Arama ve filtre:** kod, ad, model, barkod, kategori ve marka adında kısmi arama yapılır; büyük/küçük harf ve Türkçe harfler önemsizdir (`ISIK` ↔ `ışık`). Kategori, marka, depo, durum ve "yalnızca kritik stok" ile süzülür; sütun başlığına tıklayarak sıralanır.

**Pasife alma:** kartlar silinmez. Pasif kart listede varsayılan olarak gizlenir, yeni hareket almaz; "Aktifleştir" ile geri açılır.

**Stok bakiyesi** hiçbir yere elle yazılmaz; hareketlerden hesaplanır.

### Stok hareketleri

*Stok Hareketleri → Yeni hareket* (ya da ürün detayında *Stok hareketi*):

| Tür | Ne yapar |
| --- | --- |
| Açılış stoğu | Devreden miktar ve birim maliyet girişi |
| Stok giriş | Depoya miktar ekler; birim maliyet boşsa ürünün alış fiyatı kullanılır |
| Stok çıkış | Depodan düşer; maliyet otomatik (ortalama) |
| Transfer | Kaynak depodan düşer, hedefe ekler (tek işlemde) |
| Sayım düzeltme | Sayılan gerçek miktarı girersiniz; fark "sayım fazlası/eksiği" hareketi olur |

- Bakiyeden fazla çıkış **engellenir** (Ayarlar'dan negatif stok açılabilir).
- Hareketler silinmez/değiştirilmez. Hatalı hareketi **İptal** düğmesiyle iptal edin: ters hareket oluşur, orijinal "İptal edildi" rozetini alır, aynı hareket bir daha iptal edilemez. Girişin iptali için stok yetmiyorsa iptal reddedilir.
- **Maliyet:** hareketli ağırlıklı ortalama. Örn. 10 adet × 10 ₺ + 10 adet × 20 ₺ girişten sonra ortalama 15 ₺; çıkışlar 15 ₺ ile değerlenir.
- **Kritik stok:** ürün kartında "Minimum stok" tanımlıysa, toplam stok bu seviyeye ya da altına inince "Kritik" rozeti ve Ana Sayfa'da uyarı çıkar.

### Kategori, marka, birim, depo

Kendi sayfalarından eklenir/düzenlenir. Adlar büyük-küçük harf farkı gözetmeden benzersizdir. Ondalıklı miktar yalnızca "ondalıklı miktar kabul eder" işaretli birimlerde (Kg, Metre, Litre) girilebilir. Varsayılan depo pasife alınamaz.

## Cari yönetimi

**Cari kart:** *Cari Kartlar / Müşteriler / Tedarikçiler → Yeni*. Tür: Müşteri, Tedarikçi ya da Müşteri ve tedarikçi. Vergi numarası 10 haneli (sağlama basamağı denetlenir) ya da 11 haneli T.C. kimlik numarası olabilir; IBAN `TR` + 24 hane ve mod-97 kontrolünden geçmelidir. Cari kodu boşsa `CR-000001` üretilir. Para birimi, hareket girildikten sonra değiştirilemez.

**Açılış bakiyesi:** kart oluştururken yön (Borç / Alacak) ve tutar girilir.

### Borç, alacak ve bakiye nasıl okunur?

> **Bakiye = toplam borç − toplam alacak**
> **Pozitif → "Borçlu"**: cari bize borçlu · **Negatif → "Alacaklı"**: biz cariye borçluyuz.

- **Müşteri:** satış → *Borç kaydı* (bakiye artar) · **Tahsilat** → alacak yazar (bakiye azalır).
- **Tedarikçi:** alış → *Alacak kaydı* (bakiye eksiye gider = borcumuz) · **Ödeme** → borç yazar (borcumuz azalır).
- Tahsilat yalnızca müşteri/ikisi, ödeme yalnızca tedarikçi/ikisi carilerine girilir.
- Farklı para birimleri hiçbir yerde toplanmaz; her cari kendi para biriminde izlenir.

**Risk limiti:** limit tanımlıysa ve bakiye limiti aşarsa kayıt yine yapılır ama uyarı çıkar; kartta ve listede "Risk limiti aşıldı" rozeti görünür.

**İptal:** hareketler silinmez; *İptal* ters kayıt oluşturur (bir kez).

**Ekstre:** cari detayında *Hesap ekstresi* sekmesi: başlangıç/bitiş tarihi seçilebilir; devir bakiyesi, yürüyen bakiye, toplamlar gösterilir. Hareketi olan cariler silinmez, yalnızca pasife alınır.

## Satış yönetimi

**Yeni satış fişi:** *Satış Yönetimi → Yeni Satış Fişi* (ya da cari detayında **Satış fişi**). Müşteriyi seçin, satırlara ürün, depo, miktar, birim fiyat (**KDV hariç**), iskonto % ve KDV % girin. Ürün seçilince satış fiyatı ve KDV oranı karttan gelir (ürün para birimi carininkinden farklıysa fiyat elle girilir). Toplamlar canlı hesaplanır.

**Kaydet ve onayla:** fiş `SF-000001` biçiminde numaralanır ve aynı anda
- her satır için seçilen depodan **stok çıkışı**,
- toplam tutar kadar cariye **borç** (vade: boşsa belge tarihi + carinin vade günü)

oluşur. Bir satırda stok yetmezse **hiçbir şey kaydedilmez**, hatalı satır mesajda belirtilir.

**Risk limiti:** müşteri limiti aşılırsa satış kaydedilir ve uyarı çıkar. *Ayarlar → Risk limitini aşan satışı engelle* açıksa satış yapılmaz.

**İptal:** fiş detayında *Fişi iptal et*. Stok ve cari ters kayıtlarla geri alınır; fiş silinmez, listede "İptal" olarak kalır. Satışa bağlı stok/cari hareketleri tek tek iptal edilemez; hareket listelerinde "İptal" yerine fiş numarası bağlantısı görünür.

**Kâr:** fiş detayında satılan malın maliyeti (ortalama maliyet) ve brüt kâr gösterilir; TRY dışındaki fişlerde kâr hesaplanmaz.

> Satış fişi mali belge (fatura) değildir. Taslak, düzenleme ve yazdırma henüz yoktur; hatalı fişi iptal edip yeniden girin.

## Dışa aktarma

Stok kartları, stok hareketleri, cariler, ekstre ve satış fişleri sayfalarındaki **Dışa aktar** düğmesi o anki filtrelerle çalışır.

- **Excel (XML tablosu):** `.xml` dosyası; Excel çift tıklamayla açar.
- **CSV (Excel uyumlu):** `;` ayırıcılı, UTF-8 BOM'lu, ondalık virgüllü.

Metin hücreleri `=`, `+`, `-`, `@` ile başlıyorsa Excel'in formül sanmaması için başına `'` eklenir.

## Ayarlar

Firma bilgileri · tema (sistem/açık/koyu) · negatif stok izni · risk limitini aşan satışı engelleme · sürüm, veri ve log klasörü bilgisi.

## Sık sorulanlar

- **Kaydı yanlışlıkla girdim, silebilir miyim?** Hareketler silinmez; iptal edin. Kartlar pasife alınır.
- **Verilerim nerede?** Bilgisayarınızda, `%APPDATA%\onfitek-erp\onfitek.db`. Yedek için uygulamayı kapatıp dosyayı kopyalayın.
- **İnternet gerekli mi?** Hayır.
