import type { NextConfig } from 'next';

const cities = [
  'delhi', 'noida', 'gurgaon', 'faridabad', 'ghaziabad',
  'bangalore', 'mumbai', 'hyderabad', 'pune', 'chennai',
  'kolkata', 'lucknow', 'ahmedabad', 'thane',
];

// All service categories now have real city pages.
// No ghost-category redirects needed.
const redirects: { source: string; destination: string; permanent: boolean }[] = [];

// room-decoration/* → balloon-decoration/* (permanent 301 HTTP redirects)
// These pages use Next.js redirect() which is a JS redirect, not HTTP 301.
// Moving them here makes them proper HTTP 301s that Google respects for crawl budget.
const roomDecorationRedirects = [
  { source: '/room-decoration', destination: '/balloon-decoration', permanent: true },
  ...cities.map(city => ({
    source: `/room-decoration-${city}`,
    destination: `/balloon-decoration-${city}`,
    permanent: true,
  })),
];

// First night decoration was removed — 301 to the closest romantic category so any indexed URLs keep working
const firstNightRedirects = [
  { source: '/first-night-decoration', destination: '/anniversary-decoration', permanent: true },
  ...cities.map(city => ({
    source: `/first-night-decoration-${city}`,
    destination: `/anniversary-decoration-${city}`,
    permanent: true,
  })),
];

// Redirect old product URLs without city → /product/delhi/[id]
// These were indexed before city was added to the URL structure
const productRedirects = [
  {
    source: '/product/:id',
    destination: '/product/delhi/:id',
    permanent: true,
  },
  // Trailing-slash variant (e.g. /product/bd-6/ from old GSC-indexed URLs)
  {
    source: '/product/:id/',
    destination: '/product/delhi/:id',
    permanent: true,
  },
];

const nextConfig: NextConfig = {
  images: {
    unoptimized: true, // Netlify handles optimization via its image CDN
    // Allow external image domains for Next/Image
    remotePatterns: [
      { protocol: 'https', hostname: 'lh3.googleusercontent.com' },
      { protocol: 'https', hostname: 'drive.google.com' },
    ],
  },
  typescript: { ignoreBuildErrors: true },
  // Add compression and performance headers
  async headers() {
    return [
      {
        source: '/api/products',
        headers: [
          // CDN caches for 10 min; serves stale for up to 1 hr while refreshing in background.
          // This means most visitors get instant responses from Netlify's edge — no GAS cold start.
          { key: 'Cache-Control', value: 'public, s-maxage=600, stale-while-revalidate=3600' },
        ],
      },
      {
        source: '/_next/static/:path*',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
        ],
      },
      {
        source: '/products/:path*',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
        ],
      },
    ];
  },
  async redirects() {
    return [...redirects, ...productRedirects, ...roomDecorationRedirects, ...firstNightRedirects];
  },
};
export default nextConfig;
