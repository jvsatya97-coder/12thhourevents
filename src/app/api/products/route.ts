import { NextResponse } from 'next/server';
import { SHEET_URL } from '@/lib/config';

// Server-side in-memory cache — shared across all requests on this Netlify function instance
let _serverCache: unknown = null;
let _cacheTime = 0;
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

export async function GET() {
  const now = Date.now();

  // Serve from memory cache if fresh
  if (_serverCache && now - _cacheTime < CACHE_TTL) {
    return NextResponse.json(_serverCache, {
      headers: {
        'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=60',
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
        headers: { 'Cache-Control': 'public, s-maxage=60', 'X-Cache': 'STALE' }
      });
      return NextResponse.json({ products: [] }, { status: 502 });
    }

    const data = await res.json();
    _serverCache = data;
    _cacheTime = now;

    return NextResponse.json(data, {
      headers: {
        'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=60',
        'X-Cache': 'MISS',
      },
    });
  } catch {
    // Return stale on error rather than failing
    if (_serverCache) return NextResponse.json(_serverCache, {
      headers: { 'Cache-Control': 'public, s-maxage=60', 'X-Cache': 'STALE' }
    });
    return NextResponse.json({ products: [] }, { status: 500 });
  }
}
