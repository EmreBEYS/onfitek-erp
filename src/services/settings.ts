import { audit, newId, nowIso, type Db } from '@database/connection'
import type { Currency } from '@shared/money'
import type { AppSettings, CompanyInput } from '@shared/schemas'
import { emptyToNull } from '@shared/text'
import type { Company } from '@shared/types'
import { getSetting, setSetting } from '@modules/common'

interface CompanyRow {
  id: string
  name: string
  taxOffice: string
  taxNumber: string
  phone: string
  email: string
  address: string
  city: string
  district: string
  currency: string
}

const COMPANY_SELECT = `SELECT id, name, COALESCE(tax_office,'') AS taxOffice, COALESCE(tax_number,'') AS taxNumber,
  COALESCE(phone,'') AS phone, COALESCE(email,'') AS email, COALESCE(address,'') AS address,
  COALESCE(city,'') AS city, COALESCE(district,'') AS district, currency FROM companies ORDER BY created_at LIMIT 1`

/** Firma bilgileri (tek kayıt) ve uygulama ayarları. */
export class SettingsService {
  constructor(private readonly db: Db) {}

  getCompany(): Company {
    const row = this.db.get<CompanyRow>(COMPANY_SELECT)
    if (!row) {
      return { id: '', name: '', taxOffice: '', taxNumber: '', phone: '', email: '', address: '', city: '', district: '', currency: 'TRY' }
    }
    return { ...row, currency: row.currency as Currency }
  }

  saveCompany(input: CompanyInput): Company {
    const { db } = this
    return db.transaction(() => {
      const cur = db.get<{ id: string }>('SELECT id FROM companies ORDER BY created_at LIMIT 1')
      const now = nowIso()
      const vals = [
        input.name.trim(), emptyToNull(input.taxOffice), emptyToNull(input.taxNumber), emptyToNull(input.phone),
        emptyToNull(input.email), emptyToNull(input.address), emptyToNull(input.city), emptyToNull(input.district),
        input.currency
      ]
      if (cur) {
        db.run(
          `UPDATE companies SET name=?, tax_office=?, tax_number=?, phone=?, email=?, address=?, city=?, district=?,
             currency=?, updated_at=? WHERE id=?`,
          [...vals, now, cur.id]
        )
        audit(db, 'companies', cur.id, 'update')
      } else {
        const id = newId()
        db.run(
          `INSERT INTO companies (id, name, tax_office, tax_number, phone, email, address, city, district, currency,
             created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
          [id, ...vals, now, now]
        )
        audit(db, 'companies', id, 'create')
      }
      return this.getCompany()
    })
  }

  getSettings(): AppSettings {
    const theme = getSetting(this.db, 'theme', 'system')
    return {
      theme: theme === 'light' || theme === 'dark' ? theme : 'system',
      allowNegativeStock: getSetting(this.db, 'allow_negative_stock', '0') === '1',
      blockOnRiskLimit: getSetting(this.db, 'block_on_risk_limit', '0') === '1'
    }
  }

  saveSettings(input: AppSettings): AppSettings {
    this.db.transaction(() => {
      setSetting(this.db, 'theme', input.theme)
      setSetting(this.db, 'allow_negative_stock', input.allowNegativeStock ? '1' : '0')
      setSetting(this.db, 'block_on_risk_limit', input.blockOnRiskLimit ? '1' : '0')
      audit(this.db, 'settings', null, 'update', input)
    })
    return this.getSettings()
  }
}
