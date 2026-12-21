// Satış fişi akışı (Sprint 00-04): fiş → stok çıkışı + cari borç; iptal → ters kayıtlar; yetersiz stokta geri alma.
// first-demo.js ve workflow.js'ten sonra aynı veri klasöründe çalışır: ONF-001 stoğu 10 Adet, "Deneme A.Ş." bakiyesi 300,00 ₺ Borçlu.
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
  const button = (text, root = document) => {
    const b = [...root.querySelectorAll('button')].find((x) => x.textContent.trim().includes(text))
    if (!b) throw new Error('Düğme bulunamadı: ' + text)
    return b
  }
  const dlg = () => document.querySelector('[role=dialog]')
  const pageText = () => document.querySelector('main').textContent
  const pick = async (input, query, optionText) => {
    setVal(input, query)
    await sleep(700)
    const opt = [...document.querySelectorAll('[role=listbox] button')].find((b) => b.textContent.includes(optionText))
    if (!opt) throw new Error('Seçenek bulunamadı: ' + optionText)
    opt.click()
    await sleep(200)
  }
  const lineInputs = () => [...document.querySelectorAll('main tbody tr')[0].querySelectorAll('input')]
  const fillSale = async (qty) => {
    location.hash = '#/satis/yeni'
    await sleep(900)
    await pick(document.querySelector('input[placeholder^="Cari kodu"]'), 'deneme', 'Deneme')
    await pick(lineInputs()[0], 'kablo', 'ONF-001')
    const [, q, price, , vat] = lineInputs()
    setVal(q, qty); setVal(price, '15'); setVal(vat, '20')
    await sleep(300)
  }
  const openProduct = async () => {
    location.hash = '#/stok/kartlar'; await sleep(900)
    setVal(document.querySelector('input[aria-label="Ürün ara"]'), 'kablo'); await sleep(700)
    document.querySelector('tbody tr').click(); await sleep(900)
  }
  const openAccount = async () => {
    location.hash = '#/cari/musteriler'; await sleep(900)
    document.querySelector('tbody tr').click(); await sleep(900)
  }

  try {
    location.hash = '#/satis/fisler'
    await sleep(900)
    ok('satış fişleri ekranı boş durum gösterir', pageText().includes('Henüz satış fişi yok'))

    // 1) satış fişi
    await fillSale('2')
    ok('canlı toplam 36,00 ₺ (2 × 15,00 + %20 KDV)', document.querySelector('[data-testid=sales-total]').textContent.includes('36,00'))
    button('Kaydet ve onayla').click(); await sleep(1200)
    ok('fiş kaydedildi ve detay açıldı (SF-000001, Onaylı)', location.hash.includes('/satis/fisler/') && pageText().includes('SF-000001') && pageText().includes('Onaylı'))
    const saleHash = location.hash

    // 2) stok ve cari etkisi
    await openProduct()
    ok('satış sonrası stok 8 Adet; hareket fişe bağlı', pageText().includes('8 Adet') && pageText().includes('SF-000001'))
    await openAccount()
    ok('satış sonrası cari bakiye 336,00 ₺ Borçlu', pageText().includes('336,00') && pageText().includes('Borçlu'))

    // 3) iptal
    location.hash = saleHash; await sleep(900)
    button('Fişi iptal et').click(); await sleep(400)
    button('İptal et', dlg()).click(); await sleep(1200)
    ok('fiş iptal edildi (silinmedi)', pageText().includes('iptal edildi') && pageText().includes('SF-000001'))
    await openProduct()
    ok('iptal sonrası stok tekrar 10 Adet', pageText().includes('10 Adet'))
    await openAccount()
    ok('iptal sonrası cari bakiye tekrar 300,00 ₺', pageText().includes('300,00') && !pageText().includes('336,00'))

    // 4) yetersiz stok: belge kaydedilmez, form açık kalır
    await fillSale('100')
    button('Kaydet ve onayla').click(); await sleep(1200)
    ok('yetersiz stok mesajı, form açık kalır', location.hash.includes('/satis/yeni') && pageText().includes('Yetersiz stok'))
    location.hash = '#/satis/fisler'; await sleep(900)
    ok('listede yalnızca iptal edilmiş tek fiş var', document.querySelectorAll('main tbody tr').length === 1 && pageText().includes('İptal'))
  } catch (e) {
    log.push({ error: String(e), url: location.hash, dialog: dlg() ? dlg().textContent.slice(0, 300) : null })
  }
  return log
})()
