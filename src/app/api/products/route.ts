import { NextResponse } from 'next/server';
import { SHEET_URL } from '@/lib/config';

// The sheet is fetched through Next's shared data cache (5 min), so all server instances reuse
// one copy instead of each cold instance waiting on the (slow) Apps Script again.
// Errors/empty answers are never cached by the CDN.
const OK_HEADERS = { 'Cache-Control': 'public, s-maxage=1800, stale-while-revalidate=3600' };
const NO_CACHE = { 'Cache-Control': 'no-store' };

export async function GET() {
  try {
    const res = await fetch(SHEET_URL, {
      next: { revalidate: 1800 },
      headers: { Accept: 'application/json', 'User-Agent': '12HEServer/1.0' },
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) return NextResponse.json({ products: [] }, { status: 502, headers: NO_CACHE });
    const data = await res.json();
    if (!data?.products?.length) return NextResponse.json({ products: [] }, { headers: NO_CACHE });
    return NextResponse.json(data, { headers: OK_HEADERS });
  } catch {
    return NextResponse.json({ products: [] }, { status: 500, headers: NO_CACHE });
  }
}
