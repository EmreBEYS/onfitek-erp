// Yeniden açılış sonrası kalıcılık + stok hareketi + cari akışı.
// Önce first-demo.js ile aynı veri klasöründe çalıştırılmalıdır (bkz. docs/TEST_REPORT.md).
(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  const log = []
  const ok = (name, pass, extra) => log.push({ name, pass: !!pass, ...(extra ? { extra } : {}) })
  const setVal = (el, v) => {
    if (!el) throw new Error('Alan bulunamadı')
    const proto = el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v)
    el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }))
  }
  const byLabel = (text) => {
    const l = [...document.querySelectorAll('[role=dialog] label, main label')].find((x) => x.textContent.trim().startsWith(text))
    if (!l) throw new Error('Etiket bulunamadı: ' + text)
    return document.getElementById(l.htmlFor)
  }
  const button = (text, root = document) => {
    const b = [...root.querySelectorAll('button')].find((x) => x.textContent.trim().includes(text))
    if (!b) throw new Error('Düğme bulunamadı: ' + text)
    return b
  }
  const dlg = () => document.querySelector('[role=dialog]')
  const save = async () => { button('Kaydet', dlg()).click(); await sleep(900) }
  const pageText = () => document.querySelector('main').textContent

  try {
    // 1) kalıcılık
    location.hash = '#/stok/kartlar'
    await sleep(900)
    setVal(document.querySelector('input[aria-label="Ürün ara"]'), 'kablo')
    await sleep(700)
    ok('yeniden açılışta kayıt bulunur (kalıcılık)', document.querySelectorAll('tbody tr').length === 1 && pageText().includes('ONF-001'))

    // 2) stok girişi
    document.querySelector('tbody tr').click()
    await sleep(900)
    ok('ürün detayı açıldı', pageText().includes('Hareket geçmişi'))
    button('Stok hareketi').click(); await sleep(500)
    setVal(byLabel('Miktar'), '10'); setVal(byLabel('Birim maliyet'), '12,50')
    await save()
    ok('giriş sonrası stok 10 Adet', pageText().includes('10 Adet'))

    // 3) çıkış ve yetersiz stok
    button('Stok hareketi').click(); await sleep(500)
    setVal(byLabel('Hareket türü'), 'out'); await sleep(200)
    setVal(byLabel('Miktar'), '100'); await save()
    ok('yetersiz stok mesajı, diyalog açık', dlg() && dlg().textContent.includes('Yetersiz stok'))
    setVal(byLabel('Miktar'), '3'); await save()
    ok('çıkış sonrası stok 7 Adet, ort. maliyet 12,50', pageText().includes('7 Adet') && pageText().includes('12,50'))

    // 4) hareket iptali
    button('İptal', [...document.querySelectorAll('tbody')].at(-1)).click(); await sleep(400)
    button('İptal et', dlg()).click(); await sleep(900)
    ok('iptal sonrası stok tekrar 10 Adet ve "İptal edildi" rozeti', pageText().includes('10 Adet') && pageText().includes('İptal edildi'))

    // 5) cari
    location.hash = '#/cari/musteriler'; await sleep(900)
    button('Yeni müşteri').click(); await sleep(500)
    setVal(byLabel('Firma unvanı'), 'Deneme A.Ş.'); await save()
    ok('cari oluşturuldu', !dlg() && pageText().includes('Deneme A.Ş.'))
    document.querySelector('tbody tr').click(); await sleep(900)
    button('Borç / alacak kaydı').click(); await sleep(500)
    setVal(byLabel('Tutar'), '500'); await save()
    button('Tahsilat').click(); await sleep(500)
    setVal(byLabel('Tutar'), '200'); await save()
    const t = pageText()
    ok('bakiye 300,00 ₺ Borçlu', t.includes('300,00') && t.includes('Borçlu'), t.slice(0, 200))

    // ekstre
    ;[...document.querySelectorAll('[role=tab]')].find((x) => x.textContent.includes('ekstre')).click(); await sleep(700)
    ok('ekstre toplamları', pageText().includes('500,00') && pageText().includes('200,00'))
  } catch (e) {
    log.push({ error: String(e), url: location.hash, dialog: dlg() ? dlg().textContent.slice(0, 300) : null })
  }
  return log
})()
