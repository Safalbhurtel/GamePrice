import type { MetadataRoute } from 'next'
import { database } from '@/lib/db'
import { gameUrl } from '@/lib/model'
export const dynamic = 'force-dynamic'
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = process.env.SITE_URL || 'http://localhost:3000'
  const { rows } = await database().query(
    'select id,title,checked from games where checked is not null order by checked desc limit 49000',
  )
  return [
    { url: origin + '/' },
    { url: origin + '/stores' },
    ...rows.map((g) => ({ url: origin + gameUrl(g), lastModified: g.checked })),
  ]
}
