import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import '@fontsource-variable/geist'
import '@fontsource-variable/space-grotesk'
import './style.css'
import { library, owner } from '@/lib/library'
import { fx } from '@/lib/providers'
import { Shell } from './shell'

// Sessions and catalogue reads require a request. Image builds have no database credentials.
export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  metadataBase: new URL(process.env.SITE_URL || 'http://localhost:3000'),
  title: { default: 'GamePrice — Compare PC game prices in Nepal', template: '%s | GamePrice' },
  description:
    'Compare PC game deals across stores in USD and estimated Nepali rupees. Track all-time lows, save games and set price alerts.',
}
export default async function Layout({ children }: { children: React.ReactNode }) {
  const [jar, initial, rate] = await Promise.all([
    cookies(),
    owner()
      .then(library)
      .catch(() => null),
    fx(),
  ])
  const theme = jar.get('theme')?.value === 'light' ? 'light' : 'dark'
  return (
    <html lang="en" data-theme={theme}>
      <body>
        <Shell
          initial={initial}
          theme={theme}
          rate={rate}
          currency={jar.get('currency')?.value === 'USD' || !rate ? 'USD' : 'NPR'}
        >
          {children}
        </Shell>
      </body>
    </html>
  )
}
