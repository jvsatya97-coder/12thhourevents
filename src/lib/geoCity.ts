// Work out which of our cities a visitor is nearest to, from the geo headers the host adds to each request.
// Netlify sends `x-nf-geo` (base64 JSON with city + latitude/longitude); Vercel/Cloudflare headers are kept as fallbacks.
const CITY_POINTS: Record<string, [number, number]> = {
  delhi: [28.6139, 77.2090], noida: [28.5355, 77.3910], gurgaon: [28.4595, 77.0266],
  faridabad: [28.4089, 77.3178], ghaziabad: [28.6692, 77.4538], bangalore: [12.9716, 77.5946],
  mumbai: [19.0760, 72.8777], hyderabad: [17.3850, 78.4867], pune: [18.5204, 73.8567],
  chennai: [13.0827, 80.2707], kolkata: [22.5726, 88.3639], lucknow: [26.8467, 80.9462],
  ahmedabad: [23.0225, 72.5714], thane: [19.2183, 72.9781],
};
const NAME_TO_SLUG: Record<string, string> = {
  'delhi': 'delhi', 'new delhi': 'delhi', 'noida': 'noida', 'greater noida': 'noida', 'gurgaon': 'gurgaon', 'gurugram': 'gurgaon',
  'faridabad': 'faridabad', 'ghaziabad': 'ghaziabad', 'bangalore': 'bangalore', 'bengaluru': 'bangalore',
  'mumbai': 'mumbai', 'navi mumbai': 'mumbai', 'hyderabad': 'hyderabad', 'secunderabad': 'hyderabad', 'pune': 'pune',
  'chennai': 'chennai', 'kolkata': 'kolkata', 'lucknow': 'lucknow', 'ahmedabad': 'ahmedabad', 'thane': 'thane',
};
const MAX_KM = 60;

function km(a: [number, number], b: [number, number]) {
  const r = Math.PI / 180, dLat = (b[0] - a[0]) * r, dLon = (b[1] - a[1]) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLon / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

/** Returns one of our city slugs, or null when the visitor is not near any of them. */
export function cityFromHeaders(h: Headers): string | null {
  let name = '';
  let lat = NaN, lon = NaN;
  const nf = h.get('x-nf-geo');
  if (nf) {
    try {
      const j = JSON.parse(atob(nf));
      name = String(j?.city || '');
      lat = Number(j?.latitude); lon = Number(j?.longitude);
    } catch { /* ignore */ }
  }
  if (!name) {
    const v = h.get('x-vercel-ip-city'); if (v) { try { name = decodeURIComponent(v); } catch { name = v; } }
    else name = h.get('cf-ipcity') || '';
  }
  const bySlug = NAME_TO_SLUG[name.trim().toLowerCase()];
  if (bySlug) return bySlug;
  if (Number.isFinite(lat) && Number.isFinite(lon)) {
    let best: string | null = null, bestD = MAX_KM;
    for (const [slug, pt] of Object.entries(CITY_POINTS)) {
      const d = km([lat, lon], pt);
      if (d < bestD) { bestD = d; best = slug; }
    }
    return best;
  }
  return null;
}
