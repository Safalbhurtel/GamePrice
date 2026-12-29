type Feed = { checked: string; stale: boolean }

// Only public catalogue data belongs here. Never extend an upstream freshness deadline.
export function feedCache<T extends Feed>(capacity: number, freshnessMs: number) {
  const recent = new Map<string, { until: number; value: T }>()
  const loading = new Map<string, Promise<T>>()
  return function cached(key: string, load: () => Promise<T>): Promise<T> {
    const hit = recent.get(key)
    if (hit && Date.now() < hit.until) return Promise.resolve(hit.value)
    const pending = loading.get(key)
    if (pending) return pending
    const result = load()
      .then((value) => {
        const until = Math.min(Date.parse(value.checked) + freshnessMs, Date.now() + 60_000)
        if (!value.stale && until > Date.now()) {
          recent.delete(key)
          if (recent.size >= capacity) recent.delete(recent.keys().next().value!)
          recent.set(key, { until, value })
        }
        return value
      })
      .finally(() => loading.delete(key))
    loading.set(key, result)
    return result
  }
}
