import type { MetadataRoute } from 'next';
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Veguitapp', short_name: 'Veguitapp', description: 'Verduras y frutas de La Vega, mañana en tu casa.',
    lang: 'es-CL', start_url: '/', display: 'standalone', background_color: '#ffffff', theme_color: '#14613a',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
