export const imageHosts = [
  'www.cheapshark.com',
  'store.ubisoft.com',
  'images.greenmangaming.com',
  'images.gog-statics.com',
  'us.gamesplanet.com',
  'sttc.gamersgate.com',
]
export function allowImage(raw: string) {
  try {
    const url = new URL(raw)
    if (
      url.protocol === 'https:' &&
      !url.port &&
      !url.username &&
      !url.password &&
      (url.hostname.endsWith('.steamstatic.com') || imageHosts.includes(url.hostname))
    )
      return url.href
  } catch {
    /* A missing thumbnail should not hide a valid price. */
  }
  return ''
}
