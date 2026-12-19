import { app, BrowserWindow, dialog, ipcMain, Menu, shell } from 'electron'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { Db } from '@database/connection'
import { loadMigrations, migrate } from '@database/migrate'
import { createContext, type AppContext } from '@services/app'
import { createHandlers, dispatch } from '@services/handlers'
import { Logger } from '@services/logger'
import type { ExportTable } from '@services/export'
import type { ExportResult } from '@shared/types'
import { runScreenshotTour } from './screenshots'

// Uygulama veri dizini sabit tutulur: %APPDATA%\onfitek-erp (macOS: ~/Library/Application Support/onfitek-erp)
app.setName('onfitek-erp')
const dataDir = process.env.ONFITEK_DATA_DIR ?? app.getPath('userData')
const dbPath = join(dataDir, 'onfitek.db')
const logger = new Logger(join(dataDir, 'logs'), process.env.ONFITEK_LOG_LEVEL === 'debug' ? 'debug' : 'info')

let mainWindow: BrowserWindow | null = null
let ctx: AppContext | null = null
let schemaVersion = 0

function migrationsDir(): string {
  return app.isPackaged ? join(process.resourcesPath, 'migrations') : join(app.getAppPath(), 'migrations')
}

function openDatabase(): AppContext {
  mkdirSync(dataDir, { recursive: true })
  const db = Db.open(dbPath)
  const migrations = loadMigrations(migrationsDir())
  const { applied } = migrate(db, migrations)
  schemaVersion = migrations.at(-1)?.id ?? 0
  if (applied.length) logger.info(`Migration uygulandı: ${applied.join(', ')}`)
  return createContext(db, logger)
}

async function saveFile(table: ExportTable, format: 'csv' | 'xml', content: string): Promise<ExportResult> {
  const stamp = new Date().toISOString().slice(0, 10)
  const options = {
    title: 'Dışa aktar',
    defaultPath: join(app.getPath('documents'), `${table.fileBase}-${stamp}.${format}`),
    filters: [format === 'csv' ? { name: 'CSV (Excel uyumlu)', extensions: ['csv'] } : { name: 'Excel XML Tablosu', extensions: ['xml'] }]
  }
  const res = mainWindow ? await dialog.showSaveDialog(mainWindow, options) : await dialog.showSaveDialog(options)
  if (res.canceled || !res.filePath) return { saved: false }
  writeFileSync(res.filePath, content, 'utf8')
  logger.info(`Dışa aktarıldı: ${res.filePath}`)
  return { saved: true, path: res.filePath }
}

function registerIpc(context: AppContext): void {
  const handlers = createHandlers(context, {
    appInfo: () => ({
      name: app.getName(),
      version: app.getVersion(),
      electron: process.versions.electron,
      node: process.versions.node,
      chrome: process.versions.chrome,
      platform: `${process.platform} ${process.arch}`,
      dataDir,
      dbPath,
      logDir: logger.dir,
      schemaVersion
    }),
    saveFile
  })
  ipcMain.handle('api', (event, channel: unknown, input: unknown) => {
    // Yalnızca uygulamanın kendi penceresinden gelen çağrılar kabul edilir.
    if (event.sender !== mainWindow?.webContents) {
      return { ok: false, error: { code: 'FORBIDDEN', message: 'Geçersiz istek kaynağı' } }
    }
    return dispatch(context, handlers, String(channel), input)
  })
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 860,
    minWidth: 1100,
    minHeight: 680,
    show: false,
    title: 'Onfitek ERP',
    backgroundColor: '#0f1b33',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true
    }
  })
  mainWindow.once('ready-to-show', () => mainWindow?.show())
  mainWindow.on('closed', () => (mainWindow = null))

  // Dış bağlantılar uygulama içinde açılmaz; gezinme engellenir.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })
  mainWindow.webContents.on('will-navigate', (e, url) => {
    const dev = process.env.ELECTRON_RENDERER_URL
    if (!(dev && url.startsWith(dev)) && !url.startsWith('file://')) e.preventDefault()
  })

  const devUrl = process.env.ELECTRON_RENDERER_URL
  if (!app.isPackaged && devUrl) void mainWindow.loadURL(devUrl)
  else void mainWindow.loadFile(join(__dirname, '../renderer/index.html'))

  if (process.env.ONFITEK_SCREENSHOTS) {
    mainWindow.webContents.once('did-finish-load', () => void runScreenshotTour(mainWindow!, process.env.ONFITEK_SCREENSHOTS!, app))
  }
}

process.on('uncaughtException', (err) => logger.error('Yakalanmayan hata', err))
process.on('unhandledRejection', (reason) => logger.error('İşlenmeyen promise reddi', reason))

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.focus()
    }
  })

  void app.whenReady().then(() => {
    try {
      ctx = openDatabase()
    } catch (err) {
      logger.error('Veritabanı açılamadı', err)
      dialog.showErrorBox('Onfitek ERP', `Veritabanı açılamadı.\n\n${String((err as Error).message)}\n\nKonum: ${dbPath}`)
      app.quit()
      return
    }
    if (process.platform !== 'darwin') Menu.setApplicationMenu(null)
    registerIpc(ctx)
    createWindow()
    logger.info(`Onfitek ERP ${app.getVersion()} başlatıldı`, { dbPath })
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  })

  app.on('window-all-closed', () => {
    ctx?.db.close()
    ctx = null
    if (process.platform !== 'darwin') app.quit()
  })
}
