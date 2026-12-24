import type { NextConfig } from 'next';
const config: NextConfig = {
  transpilePackages: ['@veguitapp/shared', '@veguitapp/db'],
  serverExternalPackages: ['@electric-sql/pglite'],
  devIndicators: false,
  async headers() {
    return [{ source: '/:path*', headers: [
      { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'Permissions-Policy', value: 'camera=(self), geolocation=(self), microphone=()' },
    ] }];
  },
};
export default config;
