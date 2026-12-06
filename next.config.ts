import type { NextConfig } from 'next';

const cities = [
  'delhi', 'noida', 'gurgaon', 'faridabad', 'ghaziabad',
  'bangalore', 'mumbai', 'hyderabad', 'pune', 'chennai',
  'kolkata', 'lucknow', 'ahmedabad', 'thane',
];

// Only redirect category-city combos that DON'T have a real page.
// All other categories have city-specific pages (e.g. /birthday-decoration-delhi)
// so Next.js serves those directly — no redirect needed or wanted.
const ghostCategories = [
  'first-night-decoration', // no city pages exist for this category
];

// Generate redirects: /ghost-category-city → /ghost-category
const redirects = cities.flatMap(city =>
  ghostCategories.map(cat => ({
    source: `/${cat}-${city}`,
    destination: `/${cat}`,
    permanent: true,
  }))
);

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

// Redirect old product URLs without city → /product/delhi/[id]
// These were indexed before city was added to the URL structure
const productRedirects = [
  {
    source: '/product/:id',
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
    return [...redirects, ...productRedirects, ...roomDecorationRedirects];
  },
};
export default nextConfig;
