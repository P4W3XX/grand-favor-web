import type { Metadata, Viewport } from 'next'
import { Suspense } from 'react'
import { Shell } from '../Shell'
import '@fontsource/albert-sans/400.css'
import '@fontsource/albert-sans/600.css'
import '@fontsource/barlow-condensed/600.css'
import 'maplibre-gl/dist/maplibre-gl.css'
import './globals.css'

const description = 'Give tasks to the people close to you and mark on the map where to do them.'
export const metadata: Metadata = {
  title: 'Grand Favor', description, openGraph: { title: 'Grand Favor', description, locale: 'en_US', alternateLocale: 'pl_PL', type: 'website' },
  appleWebApp: { capable: true, title: 'Grand Favor', statusBarStyle: 'black-translucent' },
}
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#171724' }

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en">{/* język z przeglądarki ustawia dopiero Shell */}
      <body>
        {/* Wszystko siedzi w danych przeglądarki, więc serwer daje tylko tło. */}
        <Suspense><Shell>{children}</Shell></Suspense>
      </body>
    </html>
  )
}
