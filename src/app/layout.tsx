import type { Metadata, Viewport } from 'next'
import { Suspense } from 'react'
import { Shell } from '../Shell'
import '@fontsource/albert-sans/400.css'
import '@fontsource/albert-sans/600.css'
import '@fontsource/barlow-condensed/600.css'
import 'maplibre-gl/dist/maplibre-gl.css'
import './globals.css'

const description = 'Zlecaj zadania bliskim i zaznaczaj na mapie, gdzie mają je zrobić.'
export const metadata: Metadata = {
  title: 'Grand Favor', description, openGraph: { title: 'Grand Favor', description, locale: 'pl_PL', type: 'website' },
  appleWebApp: { capable: true, title: 'Grand Favor', statusBarStyle: 'black-translucent' },
}
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#171724' }

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="pl">
      <body>
        {/* Wszystko siedzi w danych przeglądarki, więc serwer daje tylko tło. */}
        <Suspense><Shell>{children}</Shell></Suspense>
      </body>
    </html>
  )
}
