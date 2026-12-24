import type { NextConfig } from 'next'

const dev = process.env.NODE_ENV === 'development'
const server = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''
/** Strona łączy się tylko z tymi adresami, więc nawet wstrzyknięty kod nie wyśle danych gdzie indziej. */
const policy = {
  'default-src': "'self'",
  'script-src': `'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ''}`, // Next wkleja własne skrypty w stronę
  'style-src': "'self' 'unsafe-inline'",
  'img-src': "'self' data: blob: https://tiles.openfreemap.org",
  'connect-src': `'self' https://tiles.openfreemap.org ${server} ${server.replace(/^http/, 'ws')}${dev ? ' ws:' : ''}`,
  'worker-src': "'self' blob:",
  'object-src': "'none'",
  'base-uri': "'none'",
  'form-action': "'self'",
  'frame-ancestors': "'none'", // nikt nie nałoży swojej strony na naszą
}

const nextConfig: NextConfig = {
  devIndicators: false, // kółko „N” zasłaniało profil w bocznym menu
  turbopack: { rules: { '*.css': { loaders: ['@tailwindcss/turbopack'], as: '*.css' } } },
  poweredByHeader: false,
  experimental: { useOffline: true, staleTimes: { static: 86400 } }, // bez zasięgu strony otwierają się z pamięci, a brakująca czeka na internet, zamiast pokazać błąd przeglądarki
  headers: async () => [{
    source: '/(.*)',
    headers: [
      { key: 'Content-Security-Policy', value: Object.entries(policy).map((rule) => rule.join(' ')).join('; ') },
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' }, // adres linku do zadania nie wycieka do innych stron
      { key: 'Permissions-Policy', value: 'geolocation=(self), camera=(), microphone=(), payment=()' },
    ],
  }],
}

export default nextConfig
