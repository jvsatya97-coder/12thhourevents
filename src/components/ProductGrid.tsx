'use client';
import { useState, useEffect, useMemo } from 'react';
import { Product, fetchProducts, getPrice, sortProductsFeatured } from '@/lib/products';
import { useCity } from '@/context/CityContext';
import ProductCard from './ProductCard';

type SortKey = 'featured' | 'price_asc' | 'price_desc' | 'discount' | 'name_asc';

const PRICE_RANGES = [
  { label: 'All Prices', min: 0, max: Infinity },
  { label: '₹1k – ₹3k', min: 1000, max: 3000 },
  { label: '₹3k – ₹5k', min: 3000, max: 5000 },
  { label: 'Above ₹5k', min: 5000, max: Infinity },
];

const DECOR_FILTERS = [
  { label: 'All Styles', value: 'all' },
  { label: '🪟 Wall Decor', value: 'wall' },
  { label: '💍 Ring Decor', value: 'ring' },
];

interface Props { cat?: string; limit?: number; title?: string; showFilters?: boolean; initialProducts?: Product[]; alwaysShowSort?: boolean; }

function sortProducts(products: Product[], sort: SortKey, city: string, cat?: string): Product[] {
  const copy = [...products];
  if (sort === 'featured') {
    return sortProductsFeatured(copy, city, cat);
  }
  if (sort === 'price_asc' || sort === 'price_desc') {
    copy.sort((a, b) => {
      const pa = parseFloat(a.city_prices[city] || a.price || '0') || 0;
      const pb = parseFloat(b.city_prices[city] || b.price || '0') || 0;
      return sort === 'price_asc' ? pa - pb : pb - pa;
    });
    return copy;
  }
  if (sort === 'discount') {
    return copy.sort((a, b) => {
      const da = parseFloat(String(a.disc || '0')) || 0;
      const db = parseFloat(String(b.disc || '0')) || 0;
      return db - da;
    });
  }
  if (sort === 'name_asc') {
    return copy.sort((a, b) => a.name.localeCompare(b.name));
  }
  return copy;
}

// Filter by category, de-dupe, sort and collect sub-categories. Returns null when there is nothing to show yet.
function prepare(all: Product[] | undefined, cat: string | undefined, city: string, allowEmpty = false) {
  if (!all || (all.length === 0 && !allowEmpty)) return null;
  let filtered = cat ? all.filter(p => p.cat.toLowerCase().trim() === cat.toLowerCase().trim()) : all;
  if (!cat) {
    const seen = new Set<string>();
    filtered = filtered.filter(p => { if (seen.has(p.id)) return false; seen.add(p.id); return true; });
  }
  const sorted = sortProducts(filtered, 'featured', city, cat);
  const subSet = new Set<string>();
  sorted.forEach(p => { if (p.sub) subSet.add(p.sub); });
  return { sorted, subs: ['All', ...Array.from(subSet)] };
}

export default function ProductGrid({ cat, limit, title, showFilters = false, initialProducts, alwaysShowSort = false }: Props) {
  const { city } = useCity();
  // When the server already fetched the products, build the grid in the very first render
  // (no useEffect round-trip), so cards are in the HTML and nothing flashes blank before hydration.
  const prepared = useMemo(() => prepare(initialProducts, cat, city), // eslint-disable-next-line react-hooks/exhaustive-deps
    []);
  const [baseProducts, setBaseProducts] = useState<Product[]>(prepared?.sorted ?? []); // sorted by featured, all subs
  const [products, setProducts] = useState<Product[]>(prepared ? (limit ? prepared.sorted.slice(0, limit) : prepared.sorted) : []);
  const [loading, setLoading] = useState(!prepared);
  const [activeSub, setActiveSub] = useState<string>('All');
  const [activeSort, setActiveSort] = useState<SortKey>('featured');
  const [priceRange, setPriceRange] = useState(0);
  const [decorFilter, setDecorFilter] = useState('all');
  const [subs, setSubs] = useState<string[]>(prepared?.subs ?? []);

  // No server data → fetch client-side
  useEffect(() => {
    if (prepared) return;
    let cancelled = false;
    fetchProducts().then(all => {
      if (cancelled) return;
      const r = prepare(all, cat, city, true);
      setSubs(r?.subs ?? ['All']);
      setBaseProducts(r?.sorted ?? []);
      setProducts(r ? (limit ? r.sorted.slice(0, limit) : r.sorted) : []);
      setLoading(false);
    });
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cat]);

  // Re-apply filter + sort when controls change
  useEffect(() => {
    if (!baseProducts.length) return;
    const range = PRICE_RANGES[priceRange];
    let filtered = activeSub === 'All' ? baseProducts : baseProducts.filter(p => p.sub === activeSub);
    filtered = filtered.filter(p => {
      const raw = (p.city_prices?.[city] || p.price || '0').replace(/[^\d]/g, '');
      const price = parseInt(raw) || 0;
      if (price > 0 && (price < range.min || price > range.max)) return false;
      if (decorFilter === 'wall' && !p.name.toLowerCase().includes('wall')) return false;
      if (decorFilter === 'ring' && !p.name.toLowerCase().includes('ring')) return false;
      return true;
    });
    filtered = sortProducts(filtered, activeSort, city, cat);
    setProducts(limit ? filtered.slice(0, limit) : filtered);
  }, [activeSub, activeSort, priceRange, decorFilter, baseProducts, city, limit]);


  const SORT_LABELS: Record<SortKey, string> = {
    featured:   '⭐ Featured',
    price_asc:  '💰 Price: Low to High',
    price_desc: '💎 Price: High to Low',
    discount:   '🔥 Best Discount',
    name_asc:   '🔤 Name: A–Z',
  };

  if (loading) return (
    <div className="product-grid py-4">
      {[...Array(limit || 4)].map((_, i) => (
        <div key={i} className="card overflow-hidden">
          <div className="skeleton-shimmer" style={{ aspectRatio: '1/1' }} />
          <div className="p-3 space-y-2.5">
            <div className="skeleton-shimmer h-4 rounded-full w-3/4" />
            <div className="skeleton-shimmer h-3 rounded-full w-1/2" />
            <div className="skeleton-shimmer h-3.5 rounded-full w-2/5" />
            <div className="skeleton-shimmer h-9 rounded-full mt-1" />
          </div>
        </div>
      ))}
    </div>
  );

  if (!products.length) return (
    <div>
      {(showFilters || alwaysShowSort) && (() => {
        const hasActive = activeSub !== 'All' || activeSort !== 'featured' || priceRange !== 0 || decorFilter !== 'all';
        return (
          <div className="mb-5 bg-white border border-gray-200 rounded-2xl p-3 space-y-3">
            <div>
              <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wide mb-1.5">Sort By</p>
              <div className="flex flex-wrap gap-1.5">
                {(Object.keys(SORT_LABELS) as SortKey[]).filter(k => k !== 'name_asc').map(key => (
                  <button key={key} onClick={() => setActiveSort(key)}
                    className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors ${activeSort === key ? 'bg-orange-500 text-white border-orange-500' : 'bg-white text-gray-600 border-gray-200 hover:border-orange-300 hover:text-orange-600'}`}>
                    {SORT_LABELS[key].replace(/^[^\s]+\s/, '')}
                  </button>
                ))}
              </div>
            </div>
            {hasActive && (
              <button onClick={() => { setActiveSub('All'); setActiveSort('featured'); setPriceRange(0); setDecorFilter('all'); }}
                className="text-xs text-orange-500 font-semibold hover:underline">✕ Clear filters</button>
            )}
          </div>
        );
      })()}
      <div className="text-center py-10">
        <p className="text-gray-500 mb-3">No packages found{activeSub !== 'All' ? ` for "${activeSub}"` : ''}.</p>
        {activeSub !== 'All' && (
          <button onClick={() => setActiveSub('All')} className="text-orange-500 text-sm font-medium mr-4">
            ← Show all
          </button>
        )}
        <a href="https://wa.me/918073552837" className="text-orange-600 underline text-sm">
          Contact us for a custom quote →
        </a>
      </div>
    </div>
  );

  return (
    <div>
      {title && <h2 className="section-title mb-2">{title}</h2>}

      {(showFilters || alwaysShowSort) && (() => {
        const hasActive = activeSub !== 'All' || activeSort !== 'featured' || priceRange !== 0 || decorFilter !== 'all';
        return (
          <div className="mb-5 bg-white border border-gray-200 rounded-2xl p-3 space-y-3">
            {/* Sort By */}
            <div>
              <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wide mb-1.5">Sort By</p>
              <div className="flex flex-wrap gap-1.5">
                {(Object.keys(SORT_LABELS) as SortKey[]).filter(k => k !== 'name_asc').map(key => (
                  <button key={key} onClick={() => setActiveSort(key)}
                    className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors ${activeSort === key ? 'bg-orange-500 text-white border-orange-500' : 'bg-white text-gray-600 border-gray-200 hover:border-orange-300 hover:text-orange-600'}`}>
                    {SORT_LABELS[key].replace(/^[^\s]+\s/, '')}
                  </button>
                ))}
              </div>
            </div>

            {/* Price Range */}
            <div>
              <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wide mb-1.5">Price Range</p>
              <div className="flex flex-wrap gap-1.5">
                {PRICE_RANGES.map((r, i) => (
                  <button key={i} onClick={() => setPriceRange(i)}
                    className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors ${priceRange === i ? 'bg-orange-500 text-white border-orange-500' : 'bg-white text-gray-600 border-gray-200 hover:border-orange-300 hover:text-orange-600'}`}>
                    {r.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Decor Style */}
            <div>
              <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wide mb-1.5">Decor Style</p>
              <div className="flex flex-wrap gap-1.5">
                {DECOR_FILTERS.map(f => (
                  <button key={f.value} onClick={() => setDecorFilter(f.value)}
                    className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors ${decorFilter === f.value ? 'bg-orange-500 text-white border-orange-500' : 'bg-white text-gray-600 border-gray-200 hover:border-orange-300 hover:text-orange-600'}`}>
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Sub-category chips (if exist) */}
            {subs.length > 1 && (
              <div>
                <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wide mb-1.5">Style</p>
                <div className="flex gap-1.5 overflow-x-auto" style={{ scrollbarWidth: 'none' }}>
                  {subs.map(sub => (
                    <button key={sub} onClick={() => setActiveSub(sub)}
                      className={`flex-none px-3 py-1 rounded-full text-xs font-semibold border transition-colors whitespace-nowrap ${activeSub === sub ? 'bg-orange-500 text-white border-orange-500' : 'bg-white text-gray-600 border-gray-200 hover:border-orange-300 hover:text-orange-600'}`}>
                      {sub}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Footer row */}
            <div className="flex items-center justify-between pt-1 border-t border-gray-100">
              <span className="text-xs text-gray-400">{products.length} packages</span>
              {hasActive && (
                <button onClick={() => { setActiveSort('featured'); setPriceRange(0); setDecorFilter('all'); setActiveSub('All'); }}
                  className="text-xs text-orange-500 font-semibold hover:underline">
                  ✕ Reset filters
                </button>
              )}
            </div>
          </div>
        );
      })()}

      <div className="product-grid">
        {products.map((p, i) => <ProductCard key={p.id} p={p} priority={i === 0} />)}
      </div>
    </div>
  );
}
