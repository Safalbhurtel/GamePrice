import { NextResponse, type NextRequest } from 'next/server'
import { randomBytes } from 'node:crypto'
import { imageHosts } from './lib/images'

export function proxy(request: NextRequest) {
  const dev = process.env.NODE_ENV === 'development'
  const nonce = randomBytes(18).toString('base64')
  const csp = [
    "default-src 'self'",
    `img-src 'self' data: https://*.steamstatic.com ${imageHosts.map((host) => 'https://' + host).join(' ')}`,
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    `connect-src 'self'${dev ? ' ws:' : ''}`,
    "object-src 'none'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
  ].join('; ')
  const headers = new Headers(request.headers)
  headers.set('Content-Security-Policy', csp)
  const response = NextResponse.next({ request: { headers } })
  response.headers.set('Content-Security-Policy', csp)
  return response
}
export const config = { matcher: '/((?!_next/|icon.svg|favicon.ico|sitemap.xml|robots.txt).*)' }
