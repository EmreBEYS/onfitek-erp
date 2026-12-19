/** Türkçe metin yardımcıları (arama, kod normalleştirme). */

const FOLD_MAP: Record<string, string> = {
  ı: 'i',
  ş: 's',
  ç: 'c',
  ğ: 'g',
  ö: 'o',
  ü: 'u',
  â: 'a',
  î: 'i',
  û: 'u'
}

/**
 * Arama için metni katlar: Türkçe küçük harfe çevirir, Türkçe harfleri
 * ASCII karşılıklarına indirger. "KABLO", "Kablo" ve "ışık" / "ISIK" / "isik"
 * aynı sonuca ulaşır. SQLite LIKE yalnızca ASCII için büyük/küçük duyarsız
 * olduğundan arama metni uygulama tarafında üretilip saklanır.
 */
export function foldTr(input: string | null | undefined): string {
  if (!input) return ''
  const lower = input.normalize('NFC').toLocaleLowerCase('tr-TR')
  let out = ''
  for (const ch of lower) out += FOLD_MAP[ch] ?? ch
  return out
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Kod alanı: kenar boşlukları temizlenir, ASCII harfler büyütülür (Türkçe harflere dokunulmaz). */
export function normalizeCode(input: string): string {
  return input.trim().replace(/[a-z]/g, (c) => c.toUpperCase())
}

/** LIKE ifadesi için özel karakterleri kaçırır (ESCAPE '\\' ile kullanılmalı). */
export function escapeLike(input: string): string {
  return input.replace(/[\\%_]/g, (c) => `\\${c}`)
}

export function emptyToNull(input: string | null | undefined): string | null {
  const v = input?.trim()
  return v ? v : null
}
