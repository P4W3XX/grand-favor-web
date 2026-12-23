import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  devIndicators: false, // kółko „N” zasłaniało profil w bocznym menu
  turbopack: { rules: { '*.css': { loaders: ['@tailwindcss/turbopack'], as: '*.css' } } },
}

export default nextConfig
