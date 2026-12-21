import { NextResponse } from 'next/server';
import { fetchProductsServer } from '@/lib/products';

// Compact product list used only by the search box: just the fields it shows
// (no galleries / inclusions), so the download is small and parses instantly.
// fetchProductsServer goes through Next's shared data cache (5 min), so only the first
// request after expiry waits on the product sheet; everyone else gets the cached copy.
export const dynamic = 'force-dynamic';

export async function GET() {
  const all = await fetchProductsServer();
  if (!all.length) {
    // Sheet unreachable: do not let the CDN cache an empty list
    return NextResponse.json({ products: [] }, { headers: { 'Cache-Control': 'no-store' } });
  }
  const seen = new Set<string>();
  const products = all
    .filter(p => (seen.has(p.id) ? false : (seen.add(p.id), true)))
    .map(p => ({
      id: p.id, name: p.name, cat: p.cat, sub: p.sub, price: p.price, orig: p.orig, disc: p.disc,
      emoji: p.emoji, img: p.img, city_prices: p.city_prices, city_orig: p.city_orig,
    }));
  return NextResponse.json({ products }, {
    headers: { 'Cache-Control': 'public, s-maxage=1800, stale-while-revalidate=3600' },
  });
}
