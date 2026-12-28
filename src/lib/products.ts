import { SHEET_URL, LEADS_URL, WA_NUM } from './config';

// Product photos live in the repo (public/products). Serving them through the free jsDelivr CDN instead of
// Netlify saves Netlify bandwidth credits; the Netlify copy stays as the fallback if the CDN ever fails.
const JSD_PRODUCTS = 'https://cdn.jsdelivr.net/gh/jvsatya97-coder/12thhourevents@main/public/products';
function viaCdn(path: string): string {
  return path.startsWith('/products/') ? JSD_PRODUCTS + path.slice('/products'.length) : path;
}

/**
 * Extract the filename from a Cloudinary URL and return a local /products/ path.
 * e.g. https://res.cloudinary.com/w1ficzbb/image/upload/v123/12he_products/abc123.png
 *   → /products/abc123.png
 */
function cloudinaryToLocal(url: string): string {
  // Match the public_id part after the folder prefix, with optional version
  const m = url.match(/\/12he_products\/(.+)$/);
  if (!m) return url;
  const filename = m[1]; // e.g. "abc123.png" or "abc123" (no extension)
  // If no extension, Cloudinary defaults to the format in the URL or jpg
  const hasExt = /\.[a-z0-9]+$/i.test(filename);
  // Strip any Cloudinary transforms that might appear before the filename
  const cleanFilename = filename.replace(/^[^.]+,/, '').replace(/^v\d+\//, '');
  // All images are now converted to WebP — strip original extension and use .webp
  const stem = (hasExt ? cleanFilename : cleanFilename).replace(/\.[^.]+$/, '');
  return `/products/${stem}.webp`;
}

/**
 * Transform any image URL to a consistent, optimized version.
 * - Cloudinary: maps to local /products/ static file (hosted on Netlify)
 * - Google Drive: converts to lh3 CDN URL
 * - Everything else: returned as-is
 */
export function toImgUrl(url: string): string {
  if (!url) return '';
  const u = url.trim();

  // ── Cloudinary → local Netlify static file ──────────────────────────────
  if (u.includes('res.cloudinary.com')) {
    return viaCdn(cloudinaryToLocal(u));
  }
  if (u.startsWith('/products/')) return viaCdn(u);

  // ── Google Drive ────────────────────────────────────────────────────────
  // Use lh3 CDN (=w600 suffix) as primary — works on mobile without Google login.
  // The uc?export=view URL gets throttled/blocked on mobile by Google.
  const driveId = getDriveId(u);
  if (driveId) {
    return `https://lh3.googleusercontent.com/d/${driveId}=w800`;
  }

  // ── Everything else (direct URLs, imgbb, postimages, etc.) ──────────────
  return u;
}

/** Make a thumbnail version of a URL (for card grids).
 *  Cloudinary images are now local static files — same path, no resizing needed.
 *  Netlify's image CDN will handle serving efficiently. */
export function toThumbUrl(url: string): string {
  if (!url) return '';
  // Both full and thumb now use the same local file
  return toImgUrl(url);
}

/** Extract Google Drive file ID from any Drive URL */
function getDriveId(url: string): string | null {
  if (!url || !url.includes('drive.google.com')) return null;
  const fileMatch = url.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (fileMatch) return fileMatch[1];
  const idMatch = url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (idMatch) return idMatch[1];
  return null;
}

/**
 * Returns fallback URLs to try if the primary image fails to load.
 */
export function getImgFallbacks(url: string): string[] {
  if (!url) return [];

  // CDN copy of a product photo: fall back to the same file served by Netlify
  const primary = toImgUrl(url);
  if (primary.startsWith(JSD_PRODUCTS + '/')) return ['/products/' + primary.slice(JSD_PRODUCTS.length + 1)];
  if (url.startsWith('/products/')) return [];

  // Google Drive fallbacks (primary is now lh3 =w800; fall back to thumbnail then uc)
  const id = getDriveId(url);
  if (id) {
    return [
      `https://drive.google.com/thumbnail?id=${id}&sz=w800`,
      `https://drive.google.com/uc?export=view&id=${id}`,
    ];
  }

  return [];
}

export interface Product {
  id: string; name: string; cat: string; sub: string;
  cats2?: string;        // optional second category slug
  sort_order?: number;   // lower number = shown first; undefined = no preference
  variant_group?: string; // products sharing a group show as "Choose your style" options
  price: string; orig: string; disc: number; emoji: string;
  img: string; imgs: string[]; incs: string[]; excs: string[];
  city_prices: Record<string, string>; city_orig: Record<string, string>;
}

// ── Shared parser used by both server and client fetches ────────────────────
/** One item per line when the text has line breaks (commas stay inside an item); otherwise split on commas. */
function splitList(v: unknown): string[] {
  const t = String(v || '').trim();
  if (!t) return [];
  const parts = /[\n\r]/.test(t) ? t.split(/[\r\n]+/) : t.split(',');
  return parts.map(x => x.replace(/^[\s*•\-–]+/, '').trim()).filter(Boolean);
}

function parseProducts(raw: Record<string, string>[]): Product[] {
  const products = raw.map((p) => {
    const cp: Record<string, string> = {}, co: Record<string, string> = {};
    Object.keys(p).forEach(k => {
      const lk = k.toLowerCase(), v = String(p[k] || '').trim().replace(/,/g, '');
      if (!v || v === '0') return;
      if (lk.startsWith('price_')) cp[lk.slice(6)] = v;
      else if (lk.startsWith('orig_')) co[lk.slice(5)] = v;
    });

    const imgs: string[] = [];
    const main = toImgUrl(String(p.img || '').trim());
    if (main) imgs.push(main);
    for (let i = 1; i <= 9; i++) {
      const e = toImgUrl(String(p[`img${i}`] || '').trim());
      if (e && !imgs.includes(e)) imgs.push(e);
    }
    if (p.imgs) String(p.imgs).split(',').forEach((u: string) => {
      const converted = toImgUrl(u.trim());
      if (converted && !imgs.includes(converted)) imgs.push(converted);
    });

    const cats2 = String(p.cats2 || '').trim();
    const sortRaw = parseInt(String(p.sort_order || '').trim());
    const variantGroup = String(p.variant_group || '').trim();
    return {
      id: String(p.id || '').trim(),
      name: String(p.name || '').trim(),
      cat: String(p.cat || '').trim(),
      sub: String(p.sub || '').trim(),
      cats2: cats2 || undefined,
      sort_order: isNaN(sortRaw) ? undefined : sortRaw,
      variant_group: variantGroup || undefined,
      price: String(p.price || '').trim().replace(/,/g, ''),
      orig: String(p.orig || '').trim().replace(/,/g, ''),
      disc: parseInt(String(p.disc || '0')) || 0,
      emoji: String(p.emoji || '🎉').trim(),
      img: main, imgs,
      incs: Array.isArray(p.incs) ? p.incs : splitList(p.Inclusions || p.inclusions),
      excs: Array.isArray(p.excs) ? p.excs : splitList(p.Exclusions || p.exclusions),
      city_prices: cp, city_orig: co,
    } as Product;
  }).filter((p) => p.id && p.name);

  // Expand cats2 — add a copy under second category
  const expanded: Product[] = [];
  for (const p of products) {
    expanded.push(p);
    if (p.cats2) expanded.push({ ...p, cat: p.cats2, cats2: undefined });
  }
  return expanded;
}

// ── Server-side fetch (called from Server Components / generateMetadata) ─────
// Uses Next.js fetch cache: revalidates every 5 minutes so products stay fresh
// without hammering the Google Sheets API on every request.
export async function fetchProductsServer(timeoutMs = 20000): Promise<Product[]> {
  try {
    const res = await fetch(SHEET_URL, {
      next: { revalidate: 1800 }, // Next.js ISR: cache 30 minutes server-side (fewer re-renders = fewer Netlify compute credits)
      headers: { 'Accept': 'application/json', 'User-Agent': '12HEServer/1.0' },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return [];
    const data = await res.json();
    if (!data?.products?.length) return [];
    return parseProducts(data.products);
  } catch {
    return [];
  }
}

// ── In-memory cache — products loaded once per browser session ───────────────
let _cache: Product[] | null = null;
let _cacheTs = 0;
let _fetching: Promise<Product[]> | null = null;
const CLIENT_TTL = 5 * 60 * 1000; // 5 min client-side cache

const LS_KEY = '12he_products_v1';
const LS_MAX_AGE = 24 * 60 * 60 * 1000; // a day-old copy is still shown instantly, then refreshed

function readStored(): Product[] | null {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return null;
    const { t, d } = JSON.parse(raw);
    if (!Array.isArray(d) || !d.length || Date.now() - t > LS_MAX_AGE) return null;
    return parseProducts(d);
  } catch { return null; }
}

async function loadFromNetwork(): Promise<Product[]> {
  const grab = async (url: string, ms: number) => {
    const res = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(ms) });
    const data = await res.json();
    return data?.products?.length ? (data.products as Record<string, string>[]) : null;
  };
  let raw: Record<string, string>[] | null = null;
  try { raw = await grab('/api/products', 25000); } catch { /* fall through to the sheet itself */ }
  if (!raw) { try { raw = await grab(SHEET_URL, 20000); } catch { /* give up below */ } }
  if (!raw) return [];
  try { localStorage.setItem(LS_KEY, JSON.stringify({ t: Date.now(), d: raw })); } catch { /* storage full/blocked */ }
  return parseProducts(raw);
}

export async function fetchProducts(serverTimeoutMs?: number): Promise<Product[]> {
  // On the server there is no self-hosted proxy to call (http://localhost:3000 does not exist
  // on Netlify), so go straight to the sheet through Next's 5-minute data cache.
  if (typeof window === 'undefined') return fetchProductsServer(serverTimeoutMs);

  const now = Date.now();
  if (_cache !== null && _cache.length && now - _cacheTs < CLIENT_TTL) return _cache;
  if (_fetching) return _fetching;

  // Repeat visitors: show the stored copy immediately and refresh it quietly in the background.
  const stored = readStored();
  const refresh = (async () => {
    const fresh = await loadFromNetwork();
    if (fresh.length) { _cache = fresh; _cacheTs = Date.now(); }
    return fresh;
  })().finally(() => { _fetching = null; });

  if (stored) {
    _cache = stored; _cacheTs = now;
    _fetching = null;
    refresh.catch(() => {});
    return stored;
  }
  _fetching = refresh;
  return _fetching;
}

/**
 * Sort products for display — shared between server and client.
 * Pinned products (sort_order set, in primary category) come first.
 * Un-pinned: city-specific price first → higher discount → alphabetical.
 */
export function sortProductsFeatured(products: Product[], city: string, cat?: string): Product[] {
  return [...products].sort((a, b) => {
    const aOrder = (!cat || a.cat === cat) ? (a.sort_order ?? Infinity) : Infinity;
    const bOrder = (!cat || b.cat === cat) ? (b.sort_order ?? Infinity) : Infinity;
    if (aOrder !== bOrder) return aOrder - bOrder;

    // Secondary: city-specific price products first
    const aHasCity = !!(a.city_prices?.[city]);
    const bHasCity = !!(b.city_prices?.[city]);
    if (aHasCity !== bHasCity) return aHasCity ? -1 : 1;

    // Tertiary: higher discount
    const aDisc = parseFloat(String(a.disc || '0')) || 0;
    const bDisc = parseFloat(String(b.disc || '0')) || 0;
    if (bDisc !== aDisc) return bDisc - aDisc;

    // Final: alphabetical
    return a.name.localeCompare(b.name);
  });
}

export function getPrice(p: Product, city: string): string {
  const v = p.city_prices[city] || p.price || '';
  if (!v) return '';
  const n = parseFloat(v);
  return isNaN(n) ? v : '₹' + n.toLocaleString('en-IN');
}

export function getOrig(p: Product, city: string): string {
  const v = p.city_orig[city] || p.orig || '';
  if (!v) return '';
  const n = parseFloat(v);
  return isNaN(n) ? v : '₹' + n.toLocaleString('en-IN');
}

// ── UTM / source tracking ────────────────────────────────────────────────────
// Called once on page load (in layout or a client component) to capture UTM params
// and store them in sessionStorage so they survive navigation within the same tab.
const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'gclid'];

export function captureUtm() {
  if (typeof window === 'undefined') return;
  try {
    const params = new URLSearchParams(window.location.search);
    const hasUtm = UTM_KEYS.some(k => params.has(k));
    if (!hasUtm) return; // don't overwrite existing session UTMs if no params in URL
    UTM_KEYS.forEach(k => {
      const v = params.get(k);
      if (v) sessionStorage.setItem(`12he_${k}`, v);
      else sessionStorage.removeItem(`12he_${k}`);
    });
  } catch { /* sessionStorage blocked */ }
}

export function getStoredUtm(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  const result: Record<string, string> = {};
  try {
    UTM_KEYS.forEach(k => {
      const v = sessionStorage.getItem(`12he_${k}`);
      if (v) result[k] = v;
    });
    // Derive source label for CRM display
    if (result.utm_source) {
      const src = result.utm_source.toLowerCase();
      if (src.includes('google') || result.gclid) result.utm_lead_source = 'google';
      else if (src.includes('facebook') || src.includes('instagram') || src.includes('meta')) result.utm_lead_source = 'social';
      else if (src.includes('whatsapp')) result.utm_lead_source = 'whatsapp';
      else result.utm_lead_source = src;
    }
  } catch { /* blocked */ }
  return result;
}

/** JSONP helper — returns a promise that resolves with the parsed response or rejects on timeout/error */
function jsonp(url: string, params: Record<string, string>, timeoutMs = 8000): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const cbName = `_cb_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    const script = document.createElement('script');
    let done = false;

    const cleanup = () => {
      done = true;
      delete (window as Record<string, unknown>)[cbName];
      if (script.parentNode) script.parentNode.removeChild(script);
    };

    (window as Record<string, unknown>)[cbName] = (data: Record<string, unknown>) => {
      cleanup();
      resolve(data);
    };

    const timer = setTimeout(() => {
      if (!done) { cleanup(); reject(new Error('timeout')); }
    }, timeoutMs);

    script.onerror = () => {
      clearTimeout(timer);
      cleanup();
      reject(new Error('script_error'));
    };

    // action=createLead tells GAS to append a new row to the leads sheet
    const qs = new URLSearchParams({ action: 'createLead', ...params, callback: cbName }).toString();
    script.src = `${url}?${qs}`;
    document.head.appendChild(script);
  });
}

/** Save lead to localStorage as a backup in case GAS fails */
function backupLeadLocally(payload: Record<string, string>) {
  try {
    const key = 'pending_leads';
    const existing = JSON.parse(localStorage.getItem(key) || '[]');
    existing.push({ ...payload, _savedAt: new Date().toISOString() });
    localStorage.setItem(key, JSON.stringify(existing));
  } catch { /* storage unavailable */ }
}

/** Submit lead via server-side API route (no CORS issues) with fallback to direct JSONP.
 *  Uses a dedup_id so GAS can ignore exact duplicates (same phone + timestamp window). */
async function submitWithRetry(payload: Record<string, string>, attempts = 2): Promise<boolean> {
  // Add a dedup key so GAS can skip exact duplicates (e.g. double-tap, retry storm)
  const dedupPayload = { ...payload, dedup_id: `${payload.phone}_${Math.floor(Date.now() / 30000)}` };

  // Try the server-side proxy first (no CORS, reliable)
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch('/api/submit-lead', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(dedupPayload),
        signal: AbortSignal.timeout(15000),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.ok) return true;
      }
    } catch { /* network or timeout — fall through to retry */ }
    if (i < attempts - 1) await new Promise(r => setTimeout(r, 2000));
  }

  // Fallback: direct JSONP from browser (only if server proxy failed entirely)
  try {
    const result = await jsonp(LEADS_URL, dedupPayload, 12000);
    if (result && result.ok !== false) return true;
  } catch { /* also failed */ }

  return false;
}

export async function submitLead(data: Record<string, string>): Promise<{ ok: boolean }> {
  // Merge UTM data so every lead carries its traffic source
  const utms = getStoredUtm();
  const payload = { ...data, ...utms };

  // Always backup locally first so we never lose data
  backupLeadLocally(payload);

  const ok = await submitWithRetry(payload, 3);

  if (ok) {
    // Clear this lead from local backup on success
    try {
      const key = 'pending_leads';
      const existing: Record<string, string>[] = JSON.parse(localStorage.getItem(key) || '[]');
      const filtered = existing.filter(l => !(l.phone === payload.phone && l.name === payload.name));
      localStorage.setItem(key, JSON.stringify(filtered));
    } catch { /* ignore */ }
  }

  return { ok };
}

export function openWhatsApp(msg: string) {
  window.open(`https://wa.me/${WA_NUM}?text=${encodeURIComponent(msg)}`, '_blank');
}
