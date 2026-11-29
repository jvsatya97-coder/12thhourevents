'use client';
import { useState, useEffect, useRef } from 'react';
import { Product, fetchProducts, getPrice, sortProductsFeatured } from '@/lib/products';
import { useCity } from '@/context/CityContext';
import ProductCard from './ProductCard';

type SortKey = 'featured' | 'price_asc' | 'price_desc' | 'discount' | 'name_asc';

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

export default function ProductGrid({ cat, limit, title, showFilters = false, initialProducts, alwaysShowSort = false }: Props) {
  const { city } = useCity();
  const [baseProducts, setBaseProducts] = useState<Product[]>([]); // sorted by featured, all subs
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(!initialProducts || initialProducts.length === 0);
  const [activeSub, setActiveSub] = useState<string>('All');
  const [activeSort, setActiveSort] = useState<SortKey>('featured');
  const [subs, setSubs] = useState<string[]>([]);
  const [showSortMenu, setShowSortMenu] = useState(false);
  const sortRef = useRef<HTMLDivElement>(null);

  // Load products — use server-prefetched data if available, else fetch client-side
  useEffect(() => {
    const hydrate = (all: Product[]) => {
      let filtered = cat
        ? all.filter(p => p.cat.toLowerCase().trim() === cat.toLowerCase().trim())
        : all;
      if (!cat) {
        const seen = new Set<string>();
        filtered = filtered.filter(p => { if (seen.has(p.id)) return false; seen.add(p.id); return true; });
      }
      const sorted = sortProducts(filtered, 'featured', city, cat);
      const subSet = new Set<string>();
      sorted.forEach(p => { if (p.sub) subSet.add(p.sub); });
      setSubs(['All', ...Array.from(subSet)]);
      setBaseProducts(sorted);
      setProducts(limit ? sorted.slice(0, limit) : sorted);
      setLoading(false);
    };

    if (initialProducts && initialProducts.length > 0) {
      // Server already fetched — use directly, no network call needed
      hydrate(initialProducts);
      return; // skip client fetch entirely when SSR data is available
    }
    fetchProducts().then(hydrate);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cat]);

  // Re-apply filter + sort when controls change
  useEffect(() => {
    if (!baseProducts.length) return;
    let filtered = activeSub === 'All' ? baseProducts : baseProducts.filter(p => p.sub === activeSub);
    filtered = sortProducts(filtered, activeSort, city, cat);
    setProducts(limit ? filtered.slice(0, limit) : filtered);
  }, [activeSub, activeSort, baseProducts, city, limit]);

  // Close sort menu on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (sortRef.current && !sortRef.current.contains(e.target as Node)) setShowSortMenu(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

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
  );

  return (
    <div>
      {title && <h2 className="section-title mb-2">{title}</h2>}

      {(showFilters || alwaysShowSort) && (
        <div className="mb-5">
          {/* Filter bar */}
          <div className="flex items-center gap-2 bg-gray-50 border border-gray-200 rounded-2xl px-3 py-2">
            {/* Sub chips — scrollable */}
            {subs.length > 1 && (
              <div className="flex gap-1.5 overflow-x-auto flex-1" style={{ scrollbarWidth: 'none' }}>
                {subs.map(sub => (
                  <button
                    key={sub}
                    onClick={() => setActiveSub(sub)}
                    className={`flex-none px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${
                      activeSub === sub
                        ? 'bg-orange-500 text-white shadow-sm'
                        : 'bg-white border border-gray-200 text-gray-600 hover:border-orange-300 hover:text-orange-600'
                    }`}
                  >
                    {sub}
                  </button>
                ))}
              </div>
            )}

            {subs.length <= 1 && (
              <span className="text-xs text-gray-400 flex-1">{products.length} packages</span>
            )}

            {/* Divider */}
            {subs.length > 1 && <div className="w-px h-5 bg-gray-300 flex-none" />}

            {/* Sort dropdown */}
            <div className="relative flex-none" ref={sortRef}>
              <button
                onClick={() => setShowSortMenu(v => !v)}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border transition whitespace-nowrap ${
                  activeSort !== 'featured'
                    ? 'bg-orange-500 border-orange-500 text-white'
                    : 'bg-white border-gray-200 text-gray-700 hover:border-orange-300 hover:text-orange-600'
                }`}
              >
                <span>⇅ Sort</span>
                {activeSort !== 'featured' && <span className="text-[9px] opacity-80">{SORT_LABELS[activeSort].split(' ').slice(1).join(' ')}</span>}
                <span className="text-[9px] opacity-60">{showSortMenu ? '▲' : '▼'}</span>
              </button>
              {showSortMenu && (
                <div className="absolute right-0 top-full mt-1.5 bg-white rounded-2xl shadow-xl border border-gray-100 z-30 min-w-[190px] overflow-hidden">
                  {(Object.keys(SORT_LABELS) as SortKey[]).map(key => (
                    <button
                      key={key}
                      onClick={() => { setActiveSort(key); setShowSortMenu(false); }}
                      className={`w-full text-left px-4 py-2.5 text-sm transition ${
                        activeSort === key
                          ? 'bg-orange-50 text-orange-600 font-semibold'
                          : 'text-gray-700 hover:bg-gray-50'
                      }`}
                    >
                      {SORT_LABELS[key]}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Active filter tags */}
          {(activeSub !== 'All' || activeSort !== 'featured') && (
            <div className="flex items-center gap-2 mt-2 flex-wrap">
              {activeSub !== 'All' && (
                <span className="inline-flex items-center gap-1 text-xs bg-orange-100 text-orange-700 rounded-full px-2.5 py-0.5 font-medium">
                  {activeSub}
                  <button onClick={() => setActiveSub('All')} className="ml-0.5 hover:text-orange-900">×</button>
                </span>
              )}
              {activeSort !== 'featured' && (
                <span className="inline-flex items-center gap-1 text-xs bg-orange-100 text-orange-700 rounded-full px-2.5 py-0.5 font-medium">
                  {SORT_LABELS[activeSort]}
                  <button onClick={() => setActiveSort('featured')} className="ml-0.5 hover:text-orange-900">×</button>
                </span>
              )}
              {subs.length > 1 && <span className="text-xs text-gray-400">{products.length} packages</span>}
            </div>
          )}
        </div>
      )}

      <div className="product-grid">
        {products.map(p => <ProductCard key={p.id} p={p} />)}
      </div>
    </div>
  );
}
