// README'deki ilk demo (adım 1-2): ürün kaydet, aynı kodu tekrar dene, arama. Sayfa bağlamında çalışır.
(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  const log = []
  const ok = (name, pass, extra) => log.push({ name, pass: !!pass, ...(extra ? { extra } : {}) })
  const setVal = (el, v) => {
    const proto = el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v)
    el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }))
  }
  const byLabel = (text) => {
    const l = [...document.querySelectorAll('label')].find((x) => x.textContent.trim().startsWith(text))
    return l && document.getElementById(l.htmlFor)
  }
  const button = (text) => [...document.querySelectorAll('button')].find((b) => b.textContent.trim().includes(text))
  const dialogText = () => document.querySelector('[role=dialog]')?.textContent ?? ''

  async function createProduct(code, name) {
    button('Yeni stok kartı').click()
    await sleep(500)
    setVal(byLabel('Stok kodu'), code)
    setVal(byLabel('Ürün adı'), name)
    await sleep(100)
    ;[...document.querySelectorAll('[role=dialog] button')].find((b) => b.textContent.trim() === 'Kaydet').click()
    await sleep(900)
  }

  location.hash = '#/stok/kartlar'
  await sleep(1000)
  ok('boş durum gösterilir', document.body.textContent.includes('Henüz stok kartı yok'))

  await createProduct('ONF-001', 'USB Kablosu')
  ok('ürün kaydedildi, liste yenilendi', !document.querySelector('[role=dialog]') && document.body.textContent.includes('USB Kablosu'))

  await createProduct(' onf-001 ', 'Başka Ürün')
  const d = dialogText()
  ok('çakışmada diyalog açık kalır ve anlaşılır mesaj gösterir', d.includes('zaten kullanılıyor'), d.slice(0, 200))
  ok('girilen değerler korunur', byLabel('Ürün adı')?.value === 'Başka Ürün' && byLabel('Stok kodu')?.value === ' onf-001 ')
  ;[...document.querySelectorAll('[role=dialog] button')].find((b) => b.textContent.trim() === 'Vazgeç').click()
  await sleep(300)

  const q = document.querySelector('input[aria-label="Ürün ara"]')
  setVal(q, 'KABLO')
  await sleep(800)
  const rows = document.querySelectorAll('tbody tr')
  ok('arama "KABLO" tek kaydı bulur', rows.length === 1 && rows[0].textContent.includes('ONF-001'))

  // boş zorunlu alan
  setVal(q, '')
  await sleep(500)
  button('Yeni stok kartı').click()
  await sleep(500)
  ;[...document.querySelectorAll('[role=dialog] button')].find((b) => b.textContent.trim() === 'Kaydet').click()
  await sleep(500)
  ok('boş ürün adı doğrulama mesajı', dialogText().includes('Ürün adı zorunludur'))
  return log
})()
