import { directory } from '@/lib/catalogue'
import { ArrowRight } from 'lucide-react'
import Link from 'next/link'
import { Stamp, Stale, StoreMark } from '../games'
export const metadata = { title: 'PC game stores' }
export default async function Stores() {
  const { data, stale, checked } = await directory()
  return (
    <>
      {stale && <Stale />}
      <h1>Stores</h1>
      <p className="intro">Explore offers from active PC stores tracked by CheapShark.</p>
      <div className="stores">
        {data
          .filter((s) => s.active)
          .map((s) => (
            <Link key={s.id} href={`/deals?store=${s.id}&sale=1`} prefetch={false}>
              <StoreMark store={s} />
              <ArrowRight size={19} />
            </Link>
          ))}
      </div>
      <Stamp checked={checked} />
    </>
  )
}
