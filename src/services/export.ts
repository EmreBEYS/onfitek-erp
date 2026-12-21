import type { ExportInput } from '@shared/schemas'
import type { AccountService } from '@modules/accounts/service'
import type { InventoryService } from '@modules/inventory/service'
import type { SalesService } from '@modules/sales/service'

export type Cell = string | number | null
export interface ExportTable {
  name: string
  fileBase: string
  headers: string[]
  rows: Cell[][]
}

const TYPE_LABEL: Record<string, string> = {
  opening: 'Açılış', in: 'Giriş', out: 'Çıkış', transfer: 'Transfer', count_in: 'Sayım fazlası', count_out: 'Sayım eksiği',
  debit: 'Borç', credit: 'Alacak', collection: 'Tahsilat', payment: 'Ödeme', reversal: 'İptal'
}
export const movementTypeLabel = (t: string): string => TYPE_LABEL[t] ?? t
const KIND_LABEL: Record<string, string> = { customer: 'Müşteri', supplier: 'Tedarikçi', both: 'Müşteri ve tedarikçi' }

const money = (minor: number): number => minor / 100
const qty = (milli: number): number => milli / 1000
const date = (iso: string): string => (iso ? new Date(iso).toLocaleDateString('tr-TR') : '')

/** Excel'in formül olarak yorumlayabileceği metin hücrelerini etkisizleştirir (CSV/formül enjeksiyonu). */
function safeText(v: string): string {
  return /^[=+\-@\t\r]/.test(v) ? `'${v}` : v
}

export function toCsv(table: ExportTable): string {
  const cell = (c: Cell): string => {
    if (c === null) return ''
    const s = typeof c === 'number' ? String(c).replace('.', ',') : safeText(c)
    return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const lines = [table.headers, ...table.rows].map((r) => r.map(cell).join(';'))
  // BOM: Excel Türkçe karakterleri doğru okur. Ayırıcı ';' Türkçe bölge ayarlarıyla uyumludur.
  return '﻿' + lines.join('\r\n') + '\r\n'
}

const xmlEscape = (s: string): string =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c] as string)

/** Excel'in açabildiği SpreadsheetML (XML Tablosu 2003). Ek bağımlılık gerektirmez. */
export function toSpreadsheetXml(table: ExportTable): string {
  const cell = (c: Cell): string => {
    if (c === null || c === '') return '<Cell/>'
    if (typeof c === 'number') return `<Cell><Data ss:Type="Number">${c}</Data></Cell>`
    return `<Cell><Data ss:Type="String">${xmlEscape(safeText(c))}</Data></Cell>`
  }
  const head = `<Row>${table.headers.map((h) => `<Cell ss:StyleID="h"><Data ss:Type="String">${xmlEscape(h)}</Data></Cell>`).join('')}</Row>`
  const body = table.rows.map((r) => `<Row>${r.map(cell).join('')}</Row>`).join('')
  const sheet = xmlEscape(table.name.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31))
  return `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
<Styles><Style ss:ID="h"><Font ss:Bold="1"/><Interior ss:Color="#DCE6F5" ss:Pattern="Solid"/></Style></Styles>
<Worksheet ss:Name="${sheet}"><Table>${head}${body}</Table></Worksheet>
</Workbook>`
}

export function buildExportTable(
  services: { inventory: InventoryService; accounts: AccountService; sales: SalesService },
  input: ExportInput
): ExportTable {
  const { inventory, accounts, sales } = services
  switch (input.dataset) {
    case 'products': {
      const { items } = inventory.listProducts(input.products ?? {}, true)
      return {
        name: 'Stok Kartları',
        fileBase: 'stok-kartlari',
        headers: ['Stok Kodu', 'Barkod', 'Ürün Adı', 'Kategori', 'Marka', 'Model', 'Birim', 'Alış Fiyatı', 'Satış Fiyatı',
          'KDV %', 'Para Birimi', 'Stok', 'Min. Stok', 'Maks. Stok', 'Ort. Maliyet (TRY)', 'Stok Maliyeti (TRY)', 'Durum'],
        rows: items.map((p) => [
          p.code, p.barcode, p.name, p.categoryName, p.brandName, p.model, p.unitName, money(p.purchasePriceMinor),
          money(p.salePriceMinor), p.vatRate, p.currency, qty(p.stockMilli), qty(p.minStockMilli), qty(p.maxStockMilli),
          money(p.avgCostMinor), money(p.stockValueMinor), p.active ? 'Aktif' : 'Pasif'
        ])
      }
    }
    case 'movements': {
      const { items } = inventory.listMovements(input.movements ?? {}, true)
      return {
        name: 'Stok Hareketleri',
        fileBase: 'stok-hareketleri',
        headers: ['Hareket No', 'Tarih', 'Tür', 'Stok Kodu', 'Ürün', 'Kaynak Depo', 'Hedef Depo', 'Miktar', 'Birim',
          'Birim Maliyet (TRY)', 'Tutar (TRY)', 'Açıklama'],
        rows: items.map((m) => [
          m.movementNo, date(m.movementDate), m.reversalOf ? 'İptal' : movementTypeLabel(m.type), m.productCode, m.productName,
          m.sourceWarehouseName, m.targetWarehouseName, qty(m.quantityMilli), m.unitName, money(m.unitCostMinor),
          money(m.totalCostMinor), m.description
        ])
      }
    }
    case 'accounts': {
      const { items } = accounts.list(input.accounts ?? {}, true)
      return {
        name: 'Cari Kartlar',
        fileBase: 'cari-kartlar',
        headers: ['Cari Kodu', 'Tür', 'Unvan', 'Vergi No', 'Vergi Dairesi', 'Yetkili', 'Telefon', 'E-posta', 'İl', 'İlçe',
          'Para Birimi', 'Borç', 'Alacak', 'Bakiye', 'Bakiye Yönü', 'Risk Limiti', 'Vade (gün)', 'Durum'],
        rows: items.map((a) => [
          a.code, KIND_LABEL[a.kind] ?? a.kind, a.title, a.taxNumber, a.taxOffice, a.contactPerson, a.phone, a.email,
          a.city, a.district, a.currency, money(a.debitMinor), money(a.creditMinor), money(Math.abs(a.balanceMinor)),
          a.balanceMinor > 0 ? 'Borçlu' : a.balanceMinor < 0 ? 'Alacaklı' : '-', money(a.riskLimitMinor),
          a.paymentTermDays, a.active ? 'Aktif' : 'Pasif'
        ])
      }
    }
    case 'statement': {
      if (!input.statement) throw new Error('Ekstre için cari seçilmedi')
      const s = accounts.statement(input.statement)
      const rows: Cell[][] = [
        ['', '', 'Devir bakiyesi', '', null, null, money(s.carriedBalanceMinor)]
      ]
      for (const m of s.rows) {
        rows.push([date(m.movementDate), m.movementNo, m.reversalOf ? 'İptal' : movementTypeLabel(m.type), m.description,
          money(m.debitMinor), money(m.creditMinor), money(m.balanceMinor)])
      }
      rows.push(['', '', 'Toplam', '', money(s.totalDebitMinor), money(s.totalCreditMinor), money(s.closingBalanceMinor)])
      return {
        name: 'Cari Ekstre',
        fileBase: `ekstre-${s.account.code}`,
        headers: [`Tarih`, 'Hareket No', 'Tür', 'Açıklama', `Borç (${s.account.currency})`, `Alacak (${s.account.currency})`, 'Bakiye'],
        rows
      }
    }
    case 'sales': {
      const { items } = sales.list(input.sales ?? {}, true)
      return {
        name: 'Satış Fişleri',
        fileBase: 'satis-fisleri',
        headers: ['Fiş No', 'Tarih', 'Vade', 'Cari Kodu', 'Cari', 'Para Birimi', 'Brüt', 'İskonto', 'Net', 'KDV', 'Toplam',
          'Maliyet (TRY)', 'Brüt Kâr', 'Satır', 'Durum', 'Açıklama'],
        rows: items.map((d) => [
          d.documentNo, date(d.documentDate), date(d.dueDate), d.accountCode, d.accountTitle, d.currency, money(d.grossMinor),
          money(d.discountMinor), money(d.netMinor), money(d.vatMinor), money(d.totalMinor), money(d.costMinor),
          d.profitMinor === null ? null : money(d.profitMinor), d.lineCount, d.status === 'cancelled' ? 'İptal' : 'Onaylı', d.notes
        ])
      }
    }
  }
}
