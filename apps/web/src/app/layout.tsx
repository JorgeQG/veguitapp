import type { Metadata, Viewport } from 'next';
import { Figtree, Permanent_Marker } from 'next/font/google';
import 'leaflet/dist/leaflet.css';
import './globals.css';

const figtree = Figtree({ subsets: ['latin'], variable: '--font-figtree' });
const marker = Permanent_Marker({ weight: '400', subsets: ['latin'], variable: '--font-marker' });

export const metadata: Metadata = {
  title: { default: 'Veguitapp', template: '%s · Veguitapp' },
  description: 'Verduras y frutas de La Vega, mañana en tu casa.',
  robots: { index: false },
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3210'),
  appleWebApp: { title: 'Veguitapp' },
  openGraph: { siteName: 'Veguitapp', locale: 'es_CL', type: 'website' },
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#14613a' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-CL" className={`${figtree.variable} ${marker.variable}`}>
      <body className="min-h-dvh font-sans antialiased">{children}</body>
    </html>
  );
}
