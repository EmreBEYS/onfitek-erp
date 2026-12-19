import { call } from './api'
import { useAsync } from './useAsync'

/** Form ve filtre listeleri için kategori, marka, birim ve depo tanımları. */
export function useLookups() {
  const r = useAsync(async () => {
    const [categories, brands, units, warehouses] = await Promise.all([
      call('lookups.list', { kind: 'categories' }),
      call('lookups.list', { kind: 'brands' }),
      call('lookups.list', { kind: 'units' }),
      call('warehouses.list')
    ])
    return { categories, brands, units, warehouses }
  }, [])
  return {
    categories: r.data?.categories ?? [],
    brands: r.data?.brands ?? [],
    units: r.data?.units ?? [],
    warehouses: r.data?.warehouses ?? [],
    loading: r.loading && !r.data,
    reload: r.reload
  }
}
