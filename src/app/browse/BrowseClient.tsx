'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { fetchProducts, Product, getPrice, getOrig, toThumbUrl, getImgFallbacks } from '@/lib/products';
import { SERVICES } from '@/lib/config';
import { useCity } from '@/context/CityContext';
import BookingModal from '@/components/BookingModal';

// ── compact browse card ──────────────────────────────────────────────────────
function BrowseCard({ p }: { p: Product }) {
  const { city } = useCity();
  const price = getPrice(p, city);
  const orig = getOrig(p, city);
  const [imgSrc, setImgSrc] = useState(toThumbUrl(p.img));
  const [fallbackIdx, setFallbackIdx] = useState(0);
  const [imgError, setImgError] = useState(false);
  const [bookOpen, setBookOpen] = useState(false);

  const handleImgError = () => {
    const fallbacks = getImgFallbacks(p.img);
    if (fallbackIdx < fallbacks.length) {
      setImgSrc(fallbacks[fallbackIdx]);
      setFallbackIdx(f => f + 1);
    } else {
      setImgError(true);
    }
  };

  return (
    <>
      <div className="browse-card flex-shrink-0 w-[160px] sm:w-[180px] rounded-2xl overflow-hidden bg-white shadow-sm border border-gray-100 cursor-pointer group"
        onClick={() => window.location.href = `/product/${encodeURIComponent(p.id)}`}
      >
        {/* image */}
        <div className="relative w-full" style={{ aspectRatio: '1/1' }}>
          {imgSrc && !imgError ? (
            <img
              src={imgSrc}
              alt={p.name}
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={handleImgError}
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-orange-100 to-amber-50 flex items-center justify-center">
              <span className="text-4xl">{p.emoji}</span>
            </div>
          )}
          {p.disc > 0 && (
            <div className="absolute top-2 left-2 bg-green-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-md">
              {p.disc}% OFF
            </div>
          )}
        </div>

        {/* content */}
        <div className="p-2.5">
          <p className="text-xs font-semibold text-gray-800 leading-tight line-clamp-2 mb-1.5 min-h-[2.5em]">{p.name}</p>
          <div className="flex items-baseline gap-1.5 mb-2">
            <span className="text-sm font-bold text-gray-900">{price || '—'}</span>
            {orig && orig !== price && (
              <span className="text-[11px] text-gray-400 line-through">{orig}</span>
            )}
          </div>
          <button
            onClick={e => { e.stopPropagation(); setBookOpen(true); }}
            className="w-full bg-orange-500 hover:bg-orange-600 active:bg-orange-700 text-white text-xs font-semibold py-1.5 rounded-lg transition-colors"
          >
            Book
          </button>
        </div>
      </div>
      {bookOpen && <BookingModal product={p} onClose={() => setBookOpen(false)} mode="book" />}
    </>
  );
}

// ── horizontal scrollable row ────────────────────────────────────────────────
function CategoryRow({ service, products }: { service: typeof SERVICES[number]; products: Product[] }) {
  const rowRef = useRef<HTMLDivElement>(null);

  if (products.length === 0) return null;

  const viewAllHref = `/${service.slug}`;

  return (
    <section className="mb-8">
      {/* row header */}
      <div className="flex items-center justify-between mb-3 px-4">
        <div className="flex items-center gap-2">
          <span className="text-xl">{service.emoji}</span>
          <h2 className="text-base font-bold text-gray-900">{service.name}</h2>
          <span className="text-xs text-gray-400 font-medium">({products.length})</span>
        </div>
        <Link href={viewAllHref}
          className="text-xs font-semibold text-orange-500 hover:text-orange-700 flex items-center gap-0.5">
          View All →
        </Link>
      </div>

      {/* horizontal scroll strip */}
      <div
        ref={rowRef}
        className="flex gap-3 overflow-x-auto scrollbar-hide px-4 pb-2"
        style={{ scrollSnapType: 'x mandatory', WebkitOverflowScrolling: 'touch' }}
      >
        {products.slice(0, 12).map(p => (
          <div key={p.id} style={{ scrollSnapAlign: 'start' }}>
            <BrowseCard p={p} />
          </div>
        ))}
        {/* view-all card */}
        {products.length > 12 && (
          <Link href={viewAllHref}
            className="flex-shrink-0 w-[160px] sm:w-[180px] rounded-2xl overflow-hidden bg-orange-50 border-2 border-dashed border-orange-200 flex flex-col items-center justify-center gap-2 hover:bg-orange-100 transition-colors"
            style={{ aspectRatio: '0.75' }}
          >
            <span className="text-3xl">{service.emoji}</span>
            <span className="text-xs font-bold text-orange-600 text-center px-2">See all {products.length}+</span>
          </Link>
        )}
      </div>
    </section>
  );
}

// ── price range filter options ───────────────────────────────────────────────
const PRICE_RANGES = [
  { label: 'All Prices', min: 0, max: Infinity },
  { label: '₹1k – ₹3k', min: 1000, max: 3000 },
  { label: '₹3k – ₹5k', min: 3000, max: 5000 },
  { label: 'Above ₹5k', min: 5000, max: Infinity },
];

const SORT_OPTIONS = [
  { label: 'Featured', value: 'featured' },
  { label: 'Price: Low to High', value: 'price_asc' },
  { label: 'Price: High to Low', value: 'price_desc' },
  { label: 'Highest Discount', value: 'discount' },
];

const DECOR_FILTERS = [
  { label: 'All Styles', value: 'all' },
  { label: '🪟 Wall Decor', value: 'wall' },
  { label: '💍 Ring Decor', value: 'ring' },
];

function getNumericPrice(p: Product, city: string): number {
  const raw = (p.city_prices?.[city] || p.price || '0').replace(/[^\d]/g, '');
  return parseInt(raw) || 0;
}

// ── sessionStorage helpers (survive back-navigation) ─────────────────────────
const SS_KEY = 'browse_filters';
type Filters = { sortBy: string; priceRange: number; decorFilter: string; activeTab: string };

function loadFilters(): Filters | null {
  try {
    const raw = sessionStorage.getItem(SS_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as Filters;
  } catch { return null; }
}

function saveFilters(f: Filters) {
  // Write synchronously so navigation that starts immediately after a state change
  // still captures the latest values (useEffect fires too late in that race).
  try { sessionStorage.setItem(SS_KEY, JSON.stringify(f)); } catch { /* ignore */ }
}

// ── main page ────────────────────────────────────────────────────────────────
export default function BrowsePage() {
  const { city } = useCity();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  // Read once from sessionStorage for initial state — lazy initializer runs only on mount
  const [activeTab, setActiveTabRaw] = useState<string>(() =>
    (typeof window !== 'undefined' ? loadFilters()?.activeTab : null) ?? 'all'
  );
  const [priceRange, setPriceRangeRaw] = useState<number>(() =>
    (typeof window !== 'undefined' ? loadFilters()?.priceRange : null) ?? 0
  );
  const [sortBy, setSortByRaw] = useState<string>(() =>
    (typeof window !== 'undefined' ? loadFilters()?.sortBy : null) ?? 'featured'
  );
  const [decorFilter, setDecorFilterRaw] = useState<string>(() =>
    (typeof window !== 'undefined' ? loadFilters()?.decorFilter : null) ?? 'all'
  );
  const [showFilters, setShowFilters] = useState(false);
  const tabsRef = useRef<HTMLDivElement>(null);

  // Keep a ref of current values so sync wrappers can read latest without stale closures
  const filtersRef = useRef<Filters>({ sortBy, priceRange, decorFilter, activeTab });
  filtersRef.current = { sortBy, priceRange, decorFilter, activeTab };

  // Wrapped setters that persist synchronously before React re-renders
  const setActiveTab = (v: string) => {
    const f = { ...filtersRef.current, activeTab: v };
    saveFilters(f);
    setActiveTabRaw(v);
  };
  const setPriceRange = (v: number) => {
    const f = { ...filtersRef.current, priceRange: v };
    saveFilters(f);
    setPriceRangeRaw(v);
  };
  const setSortBy = (v: string) => {
    const f = { ...filtersRef.current, sortBy: v };
    saveFilters(f);
    setSortByRaw(v);
  };
  const setDecorFilter = (v: string) => {
    const f = { ...filtersRef.current, decorFilter: v };
    saveFilters(f);
    setDecorFilterRaw(v);
  };

  useEffect(() => {
    fetchProducts().then(ps => { setProducts(ps); setLoading(false); });
  }, []);

  // apply price + decor filters
  const filterProducts = (ps: Product[]) => {
    const range = PRICE_RANGES[priceRange];
    return ps.filter(p => {
      const price = getNumericPrice(p, city);
      if (price > 0 && (price < range.min || price > range.max)) return false;
      if (decorFilter === 'wall' && !p.name.toLowerCase().includes('wall')) return false;
      if (decorFilter === 'ring' && !p.name.toLowerCase().includes('ring')) return false;
      return true;
    });
  };

  // apply sort
  const sortProducts = (ps: Product[]) => {
    const sorted = [...ps];
    if (sortBy === 'price_asc') sorted.sort((a, b) => getNumericPrice(a, city) - getNumericPrice(b, city));
    else if (sortBy === 'price_desc') sorted.sort((a, b) => getNumericPrice(b, city) - getNumericPrice(a, city));
    else if (sortBy === 'discount') sorted.sort((a, b) => (b.disc || 0) - (a.disc || 0));
    return sorted;
  };

  // group by cat (use original cat, not cats2 duplicates)
  const byCategory = (cat: string) =>
    sortProducts(filterProducts(products.filter(p => p.cat === cat)));

  const activeTabs = SERVICES.filter(s => s.cat !== 'addons' && products.filter(p => p.cat === s.cat).length > 0);
  const visibleTabs = SERVICES.filter(s => s.cat !== 'addons' && byCategory(s.cat).length > 0);

  const scrollTabIntoView = (slug: string) => {
    const el = tabsRef.current?.querySelector(`[data-tab="${slug}"]`) as HTMLElement | null;
    el?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
  };

  const handleTabClick = (slug: string) => {
    setActiveTab(slug);
    scrollTabIntoView(slug);
    if (slug !== 'all') {
      const section = document.getElementById(`cat-${slug}`);
      if (section) {
        const y = section.getBoundingClientRect().top + window.scrollY - 110;
        window.scrollTo({ top: y, behavior: 'smooth' });
      }
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const hasActiveFilters = priceRange !== 0 || sortBy !== 'featured' || decorFilter !== 'all';

  return (
    <div className="min-h-screen bg-gray-50 pb-mobile">
      {/* ── page header ── */}
      <div className="bg-white border-b border-gray-100 px-4 pt-5 pb-3">
        <Link href="/" className="text-orange-500 text-sm font-medium inline-flex items-center gap-1 mb-3">
          ← Home
        </Link>
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-gray-900">Browse All Services</h1>
            <p className="text-sm text-gray-500 mt-0.5">Decoration packages across all categories</p>
          </div>
          <button
            onClick={() => setShowFilters(f => !f)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
              hasActiveFilters
                ? 'bg-orange-500 text-white border-orange-500'
                : 'bg-white text-gray-600 border-gray-200 hover:border-orange-300'
            }`}
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4h18M7 12h10M11 20h2" />
            </svg>
            Filters{hasActiveFilters ? ' ●' : ''}
          </button>
        </div>
      </div>

      {/* ── filter panel ── */}
      {showFilters && (
        <div className="bg-white border-b border-gray-100 px-4 py-3 space-y-3">
          {/* Sort */}
          <div>
            <p className="text-xs font-bold text-gray-500 uppercase mb-1.5">Sort By</p>
            <div className="flex flex-wrap gap-1.5">
              {SORT_OPTIONS.map(opt => (
                <button
                  key={opt.value}
                  onClick={() => setSortBy(opt.value)}
                  className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors ${
                    sortBy === opt.value
                      ? 'bg-orange-500 text-white border-orange-500'
                      : 'bg-white text-gray-600 border-gray-200 hover:border-orange-300'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Price Range */}
          <div>
            <p className="text-xs font-bold text-gray-500 uppercase mb-1.5">Price Range</p>
            <div className="flex flex-wrap gap-1.5">
              {PRICE_RANGES.map((r, i) => (
                <button
                  key={i}
                  onClick={() => setPriceRange(i)}
                  className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors ${
                    priceRange === i
                      ? 'bg-orange-500 text-white border-orange-500'
                      : 'bg-white text-gray-600 border-gray-200 hover:border-orange-300'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>

          {/* Decor Style */}
          <div>
            <p className="text-xs font-bold text-gray-500 uppercase mb-1.5">Decor Style</p>
            <div className="flex flex-wrap gap-1.5">
              {DECOR_FILTERS.map(f => (
                <button
                  key={f.value}
                  onClick={() => setDecorFilter(f.value)}
                  className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors ${
                    decorFilter === f.value
                      ? 'bg-orange-500 text-white border-orange-500'
                      : 'bg-white text-gray-600 border-gray-200 hover:border-orange-300'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Reset */}
          {hasActiveFilters && (
            <button
              onClick={() => { setPriceRange(0); setSortBy('featured'); setDecorFilter('all'); }}
              className="text-xs text-orange-500 font-semibold hover:underline"
            >
              ✕ Reset all filters
            </button>
          )}
        </div>
      )}

      {/* ── sticky category tabs ── */}
      <div className="sticky top-0 z-30 bg-white border-b border-gray-100 shadow-sm">
        <div
          ref={tabsRef}
          className="flex gap-1.5 overflow-x-auto scrollbar-hide px-3 py-2.5"
          style={{ scrollSnapType: 'x mandatory' }}
        >
          {/* All tab */}
          <button
            data-tab="all"
            onClick={() => handleTabClick('all')}
            className={`flex-shrink-0 px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
              activeTab === 'all'
                ? 'bg-orange-500 text-white'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
          >
            All
          </button>
          {activeTabs.map(s => (
            <button
              key={s.slug}
              data-tab={s.slug}
              onClick={() => handleTabClick(s.slug)}
              className={`flex-shrink-0 px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors flex items-center gap-1 ${
                activeTab === s.slug
                  ? 'bg-orange-500 text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
              style={{ scrollSnapAlign: 'start' }}
            >
              <span>{s.emoji}</span> {s.name}
            </button>
          ))}
        </div>
      </div>

      {/* ── content ── */}
      <div className="pt-4">
        {loading ? (
          // skeleton
          <div className="px-4 space-y-8">
            {[1, 2, 3].map(i => (
              <div key={i}>
                <div className="h-5 w-40 bg-gray-200 rounded mb-3 animate-pulse" />
                <div className="flex gap-3">
                  {[1, 2, 3, 4].map(j => (
                    <div key={j} className="flex-shrink-0 w-[160px] h-[230px] bg-gray-200 rounded-2xl animate-pulse" />
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <>
            {visibleTabs.map(service => (
              <div key={service.slug} id={`cat-${service.slug}`}>
                <CategoryRow service={service} products={byCategory(service.cat)} />
              </div>
            ))}
            {visibleTabs.length === 0 && (
              <div className="text-center py-20 text-gray-400">
                <span className="text-5xl">🔍</span>
                <p className="mt-3 font-medium">No packages match your filters</p>
                <button
                  onClick={() => { setPriceRange(0); setSortBy('featured'); setDecorFilter('all'); }}
                  className="mt-3 text-sm text-orange-500 font-semibold hover:underline"
                >
                  Reset filters
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* ── bottom padding ── */}
      <div className="h-8" />
    </div>
  );
}
