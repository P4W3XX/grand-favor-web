import type { MetadataRoute } from 'next'

/** Dzięki temu stronę można dodać do ekranu początkowego jak apkę. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Grand Favor', short_name: 'Grand Favor', lang: 'en', start_url: '/', display: 'standalone', background_color: '#1e1e2c', theme_color: '#171724',
    icons: [192, 512].map((size) => ({ src: `/icon-${size}.png`, sizes: `${size}x${size}`, type: 'image/png' })),
  }
}
