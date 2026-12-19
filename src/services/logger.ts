import { appendFileSync, mkdirSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'

export type LogLevel = 'debug' | 'info' | 'warn' | 'error'
const ORDER: Record<LogLevel, number> = { debug: 0, info: 1, warn: 2, error: 3 }

/** Günlük dosyaya yazan basit logger (userData/logs/app-YYYY-MM-DD.log). Eski dosyalar temizlenir. */
export class Logger {
  constructor(
    readonly dir: string,
    private readonly level: LogLevel = 'info',
    private readonly keepDays = 14
  ) {
    mkdirSync(dir, { recursive: true })
    this.prune()
  }

  private write(level: LogLevel, message: string, meta?: unknown): void {
    if (ORDER[level] < ORDER[this.level]) return
    const now = new Date()
    const line = `${now.toISOString()} [${level.toUpperCase()}] ${message}${meta === undefined ? '' : ' ' + serialize(meta)}\n`
    try {
      appendFileSync(join(this.dir, `app-${now.toISOString().slice(0, 10)}.log`), line, 'utf8')
    } catch {
      /* günlük yazılamıyorsa uygulama çalışmaya devam eder */
    }
    if (level === 'error') console.error(line.trimEnd())
    else if (process.env.ONFITEK_VERBOSE) console.log(line.trimEnd())
  }

  debug = (m: string, meta?: unknown) => this.write('debug', m, meta)
  info = (m: string, meta?: unknown) => this.write('info', m, meta)
  warn = (m: string, meta?: unknown) => this.write('warn', m, meta)
  error = (m: string, meta?: unknown) => this.write('error', m, meta)

  private prune(): void {
    const limit = Date.now() - this.keepDays * 86_400_000
    try {
      for (const f of readdirSync(this.dir)) {
        const m = /^app-(\d{4}-\d{2}-\d{2})\.log$/.exec(f)
        if (m && Date.parse(m[1]!) < limit) rmSync(join(this.dir, f), { force: true })
      }
    } catch {
      /* yoksay */
    }
  }
}

function serialize(meta: unknown): string {
  if (meta instanceof Error) return `${meta.name}: ${meta.message}\n${meta.stack ?? ''}`
  try {
    return JSON.stringify(meta)
  } catch {
    return String(meta)
  }
}
