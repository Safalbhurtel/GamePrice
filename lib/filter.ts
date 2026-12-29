import { z } from 'zod'
export const sorts = {
  top: 'Best deals',
  popular: 'Most reviewed',
  discount: 'Biggest discount',
  recent: 'Recently updated',
  price: 'Lowest price',
  new: 'Newest releases',
  rated: 'Metacritic score',
  name: 'Title A–Z',
}
const upstream = {
  top: 'DealRating',
  popular: 'ReviewCount',
  discount: 'Savings',
  recent: 'Recent',
  price: 'Price',
  new: 'Release',
  rated: 'Metacritic',
  name: 'Title',
}
export const filters = z.object({
  q: z.string().trim().max(100).catch(''),
  sort: z.enum(sortsKeys()).optional().catch(undefined),
  store: z.coerce.number().int().positive().max(2147483647).catch(0),
  sale: z.literal('1').optional().catch(undefined),
  rating: z.enum(['70', '80', '90', '95']).optional().catch(undefined),
  budget: z.coerce.number().positive().max(10000000).optional().catch(undefined),
  unit: z.enum(['USD', 'NPR']).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10000).catch(1),
})
function sortsKeys() {
  return Object.keys(sorts) as [keyof typeof sorts, ...(keyof typeof sorts)[]]
}
export function query(f: z.infer<typeof filters>, rate: number) {
  const sort = f.sort ?? (f.q ? 'popular' : 'top')
  const params: Record<string, string> = {
    sortBy: upstream[sort],
    pageSize: '40',
    pageNumber: String(f.page - 1),
  }
  if (sort === 'popular') params.desc = '1'
  if (f.q) params.title = f.q
  if (f.store) params.storeID = String(f.store)
  if (f.sale) params.onSale = '1'
  if (f.rating) params.steamRating = f.rating
  const max = f.budget ? Math.round(f.budget * 100) : Infinity
  const ceiling = Math.ceil(max / 100 / rate)
  if (ceiling < 50) params.upperPrice = String(ceiling)
  return { sort, params, max }
}
