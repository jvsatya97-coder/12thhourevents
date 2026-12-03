import { NextResponse } from 'next/server';
import { SHEET_URL } from '@/lib/config';

// Server-side in-memory cache — shared across all requests on this Netlify function instance
let _serverCache: unknown = null;
let _cacheTime = 0;
const CACHE_TTL = 10 * 60 * 1000; // 10 minutes in-memory

// CDN cache headers:
// s-maxage=600: Netlify CDN serves from edge for 10 min (no function invocation)
// stale-while-revalidate=3600: serve stale for up to 1 hr while refreshing in background
const CDN_HEADERS = 'public, s-maxage=600, stale-while-revalidate=3600';

export async function GET() {
  const now = Date.now();

  // Serve from memory cache if fresh
  if (_serverCache && now - _cacheTime < CACHE_TTL) {
    return NextResponse.json(_serverCache, {
      headers: {
        'Cache-Control': CDN_HEADERS,
        'X-Cache': 'HIT',
      },
    });
  }

  try {
    const res = await fetch(SHEET_URL, {
      headers: { 'Accept': 'application/json', 'User-Agent': '12HEServer/1.0' },
      signal: AbortSignal.timeout(15000),
    });

    if (!res.ok) {
      // Return stale cache if available
      if (_serverCache) return NextResponse.json(_serverCache, {
        headers: { 'Cache-Control': CDN_HEADERS, 'X-Cache': 'STALE' }
      });
      return NextResponse.json({ products: [] }, { status: 502 });
    }

    const data = await res.json();
    _serverCache = data;
    _cacheTime = now;

    return NextResponse.json(data, {
      headers: {
        'Cache-Control': CDN_HEADERS,
        'X-Cache': 'MISS',
      },
    });
  } catch {
    // Return stale on error rather than failing
    if (_serverCache) return NextResponse.json(_serverCache, {
      headers: { 'Cache-Control': CDN_HEADERS, 'X-Cache': 'STALE' }
    });
    return NextResponse.json({ products: [] }, { status: 500 });
  }
}
