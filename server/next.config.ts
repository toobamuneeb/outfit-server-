import path from 'node:path';
import type { NextConfig } from 'next';

// The mobile app calls the routes in app/api; app/admin is the admin portal.
const nextConfig: NextConfig = {
  eslint: { ignoreDuringBuilds: true },
  // The app's own lockfile sits one folder up; this server is a separate project.
  outputFileTracingRoot: path.resolve(__dirname),
  headers: async () => [
    {
      source: '/admin/:path*',
      headers: [
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'same-origin' },
        { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
      ],
    },
  ],
};

export default nextConfig;
