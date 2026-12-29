'use server'
import { z } from 'zod'
import { owner, library } from '@/lib/library'
import { transaction } from '@/lib/db'
import { consume } from '@/lib/source'
import { compare, context } from '@/lib/catalogue'

const edit = z
  .object({
    id: z.number().int().positive().max(2147483647),
    type: z.enum(['save', 'remove', 'watch', 'cancel']),
    target: z.number().int().min(0).max(1000000000).optional(),
    currency: z.enum(['USD', 'NPR']).optional(),
  })
  .strict()
export async function updateLibrary(input: z.infer<typeof edit>) {
  const { id, type, target, currency } = edit.parse(input)
  const user = await owner(true)
  if (!user || !(await consume('user:' + user, 40, 60)))
    return { error: 'Too many changes. Try again in a minute.' }
  const table = type === 'watch' || type === 'cancel' ? 'alerts' : 'wishlist'
  const ok = await transaction(async (db) => {
    await db.query('select id from sessions where id=$1 for update', [user])
    if (type === 'cancel' || type === 'remove')
      await db.query(`delete from ${table} where owner=$1 and game=$2`, [user, id])
    else {
      const count = await db.query(`select count(*) from ${table} where owner=$1 and game<>$2`, [
        user,
        id,
      ])
      if (Number(count.rows[0].count) >= 25) return false
      if (type === 'save')
        await db.query('insert into wishlist(owner,game) values($1,$2) on conflict do nothing', [
          user,
          id,
        ])
      else if (target !== undefined && currency)
        await db.query(
          `insert into alerts(owner,game,target,currency) values($1,$2,$3,$4)
        on conflict(owner,game) do update set target=excluded.target,currency=excluded.currency,created=now(),fired=null,matched=null`,
          [user, id, target, currency],
        )
      else throw Error('Invalid alert')
    }
    return true
  })
  if (!ok) return { error: 'You can track up to 25 games here. Remove a game first.' }
  if (type === 'watch') {
    try {
      const { stores, rate } = await context()
      await compare([id], stores, rate)
    } catch (e) {
      console.warn(
        'Alert stored. Initial check deferred:',
        e instanceof Error ? e.message : 'source unavailable',
      )
    }
  }
  return { data: await library(user) }
}
