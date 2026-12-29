/** @type {import('next').NextConfig} */
const config = {
  devIndicators: false,
  poweredByHeader: false,
  serverExternalPackages: ['pg'],
  images: {
    minimumCacheTTL: 86400,
    deviceSizes: [960, 1280, 1920],
    imageSizes: [128, 256, 460, 640],
    maximumRedirects: 0,
    remotePatterns: ['header', 'library_hero', '*/capsule_231x87'].map((kind) => ({
      protocol: 'https',
      hostname: 'shared.fastly.steamstatic.com',
      port: '',
      pathname: `/store_item_assets/steam/apps/*/${kind}.jpg`,
      search: '',
    })),
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(),microphone=(),geolocation=()' },
        ],
      },
    ]
  },
}
export default config
