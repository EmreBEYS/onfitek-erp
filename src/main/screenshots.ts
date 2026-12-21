import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { App, BrowserWindow } from 'electron'

const ROUTES = [
  'dashboard', 'stok/kartlar', 'stok/hareketler', 'stok/kategoriler', 'stok/depolar',
  'cari/kartlar', 'cari/musteriler', 'cari/tedarikciler', 'satis/fisler', 'satis/yeni', 'ayarlar'
]

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

/**
 * Geliştirici araçları (yalnızca ortam değişkeni verilirse çalışır, normal kullanımda devre dışıdır):
 *  - ONFITEK_SCREENSHOTS=<klasör>   → ana ekranların PNG görüntüsünü alır ve çıkar.
 *  - ONFITEK_WINDOW=1366x768        → pencere içerik boyutunu ayarlar (çözünürlük denemesi).
 *  - ONFITEK_E2E_SCRIPT=<dosya.js>  → dosyadaki betiği sayfada çalıştırır; sonucu <klasör>/e2e-result.json'a yazar.
 */
export async function runScreenshotTour(win: BrowserWindow, dir: string, app: App): Promise<void> {
  mkdirSync(dir, { recursive: true })
  const size = /^(\d+)x(\d+)$/.exec(process.env.ONFITEK_WINDOW ?? '')
  if (size) win.setContentSize(Number(size[1]), Number(size[2]))
  await wait(1500)
  const script = process.env.ONFITEK_E2E_SCRIPT
  if (script) {
    const source = readFileSync(script, 'utf8')
    let result: unknown
    try {
      result = await win.webContents.executeJavaScript(source)
    } catch (e) {
      result = { error: String(e) }
    }
    writeFileSync(join(dir, 'e2e-result.json'), JSON.stringify(result, null, 2), 'utf8')
    writeFileSync(join(dir, 'e2e-final.png'), (await win.webContents.capturePage()).toPNG())
    app.quit()
    return
  }
  for (const route of ROUTES) {
    await win.webContents.executeJavaScript(`location.hash = '#/${route}'`)
    await wait(900)
    const image = await win.webContents.capturePage()
    writeFileSync(join(dir, `${route.replaceAll('/', '-')}.png`), image.toPNG())
  }
  app.quit()
}
