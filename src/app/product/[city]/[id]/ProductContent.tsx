'use client';
import { useState, useEffect } from 'react';
import { Product, fetchProducts, getPrice, getOrig, submitLead, toThumbUrl } from '@/lib/products';
import { useCity } from '@/context/CityContext';
import ImageGallery from '@/components/ImageGallery';
import BookingModal from '@/components/BookingModal';
import ProductCard from '@/components/ProductCard';
import CategoryBar from '@/components/CategoryBar';
import RecentlyViewed, { saveRecentlyViewed } from '@/components/RecentlyViewed';
import ShareButton from '@/components/ShareButton';
import CityModal from '@/components/CityModal';
import { SERVICES, WA_NUM } from '@/lib/config';

/* ─── Phone + Pincode capture ──────────────────────────────────────────────── */
function LeadCapture({ product, city }: { product: Product; city: string }) {
  const [phone, setPhone] = useState('');
  const [pincode, setPincode] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (phone.length < 10) return;
    setSubmitting(true);
    await submitLead({
      action: 'saveLead',
      name: '',
      phone,
      pincode,
      product: product.name,
      cat: product.cat,
      city,
      source: 'product_page',
      timestamp: new Date().toLocaleString('en-IN'),
    });
    setSubmitted(true);
    setSubmitting(false);
  };

  if (submitted) {
    return (
      <div className="bg-green-50 border border-green-200 rounded-2xl px-4 py-3 mb-4 flex items-center gap-2">
        <span className="text-green-500 text-lg">✓</span>
        <div>
          <p className="text-sm font-semibold text-green-700">Got it! We'll reach out soon.</p>
          <p className="text-xs text-green-600">Our team will call/WhatsApp you within the hour.</p>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="bg-orange-50 border border-orange-100 rounded-2xl px-4 py-3 mb-4">
      <p className="text-xs font-bold text-orange-700 mb-2">📲 Get instant availability & price</p>
      <div className="flex gap-2">
        <input
          type="tel"
          inputMode="numeric"
          placeholder="Mobile number"
          value={phone}
          onChange={e => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
          className="flex-1 min-w-0 border border-orange-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-400 bg-white"
          required
        />
        <input
          type="text"
          inputMode="numeric"
          placeholder="Pincode"
          value={pincode}
          onChange={e => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          className="w-24 border border-orange-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-400 bg-white"
        />
        <button
          type="submit"
          disabled={submitting || phone.length < 10}
          className="btn-pink py-2 px-4 text-sm disabled:opacity-50 flex-shrink-0"
        >
          {submitting ? '…' : 'Check'}
        </button>
      </div>
      <p className="text-[10px] text-orange-500 mt-1.5">No spam · Free availability check</p>
    </form>
  );
}

/* ─── Style variants ───────────────────────────────────────────────────────── */
function StyleVariants({ product, allProducts, city }: { product: Product; allProducts: Product[]; city: string }) {
  if (!product.variant_group) return null;

  // Deduplicate by id — allProducts has cats2 duplicates
  const seen = new Set<string>();
  const variants = allProducts.filter(p => {
    if (p.variant_group !== product.variant_group) return false;
    if (seen.has(p.id)) return false;
    seen.add(p.id);
    return true;
  });

  if (variants.length < 2) return null;

  return (
    <div className="mb-5">
      <h3 className="font-bold text-gray-700 mb-2 text-sm">🎨 Choose your style</h3>
      <div className="flex flex-col gap-2">
        {variants.map(v => {
          const isActive = v.id === product.id;
          const vPrice = getPrice(v, city);
          return (
            <a
              key={v.id}
              href={city ? `/product/${city}/${encodeURIComponent(v.id)}` : `/product/${encodeURIComponent(v.id)}`}
              className={`flex items-center justify-between rounded-xl px-3 py-2.5 border-2 transition-all ${
                isActive
                  ? 'border-orange-400 bg-orange-50'
                  : 'border-gray-200 bg-white hover:border-orange-300 hover:bg-orange-50/50'
              }`}
            >
              <div className="flex items-center gap-2">
                {isActive && <span className="w-2 h-2 rounded-full bg-orange-500 flex-shrink-0" />}
                {!isActive && <span className="w-2 h-2 rounded-full bg-gray-300 flex-shrink-0" />}
                <span className={`text-sm font-semibold ${isActive ? 'text-orange-700' : 'text-gray-700'}`}>
                  {v.name}
                </span>
              </div>
              <span className={`text-sm font-bold flex-shrink-0 ${isActive ? 'text-orange-600' : 'text-gray-600'}`}>
                {vPrice}
              </span>
            </a>
          );
        })}
      </div>
    </div>
  );
}

/* ─── Activities cross-sell (shown under decor products) ─────────────────── */
function actPriceNum(a: Product, city: string) {
  return parseFloat((a.city_prices[city] || a.price || '0').replace(/[^0-9.]/g, '')) || 0;
}
function Activities({ allProducts, city, selected, setSelected }: {
  allProducts: Product[]; city: string; selected: Map<string, number>; setSelected: (m: Map<string, number>) => void;
}) {
  const [sub, setSub] = useState('All');
  const seen = new Set<string>();
  const acts = allProducts.filter(p => {
    if (p.cat !== 'act-artists' || seen.has(p.id)) return false;
    seen.add(p.id);
    return true;
  }).sort((a, b) => (a.sort_order ?? 9999) - (b.sort_order ?? 9999));
  if (!acts.length) return null;
  const subs = ['All', ...Array.from(new Set(acts.map(a => a.sub).filter(Boolean)))];
  const shown = sub === 'All' ? acts : acts.filter(a => a.sub === sub);
  const toggle = (id: string) => {
    const next = new Map(selected);
    if (next.has(id)) next.delete(id); else next.set(id, 1);
    setSelected(next);
  };
  const total = acts.reduce((t, a) => t + (selected.has(a.id) ? actPriceNum(a, city) : 0), 0);
  return (
    <div className="mt-10 border-t border-gray-100 pt-6">
      <div className="flex items-center justify-between mb-1">
        <h3 className="font-extrabold text-gray-800 text-lg">🎪 Add fun activities to your party</h3>
        <span className="text-xs text-gray-400">{acts.length} options</span>
      </div>
      <p className="text-xs text-gray-500 mb-3">Magician, game host, mascots and more, booked together with your decor.</p>
      {subs.length > 2 && (
        <div className="flex gap-2 overflow-x-auto pb-2 mb-2" style={{ scrollbarWidth: 'none' } as React.CSSProperties}>
          {subs.map(x => (
            <button key={x} onClick={() => setSub(x)}
              className={`flex-none px-3 py-1 rounded-full text-xs font-semibold border whitespace-nowrap transition-colors ${sub === x ? 'bg-orange-500 text-white border-orange-500' : 'bg-white text-gray-600 border-gray-200 hover:border-orange-300'}`}>{x}</button>
          ))}
        </div>
      )}
      <div className="flex gap-3 overflow-x-auto pb-2 -mx-4 px-4" style={{ scrollbarWidth: 'none', WebkitOverflowScrolling: 'touch' } as React.CSSProperties}>
        {shown.map(a => {
          const on = selected.has(a.id);
          const thumb = toThumbUrl(a.imgs?.[0] || a.img);
          return (
            <div key={a.id} className={`flex-shrink-0 w-40 rounded-2xl border-2 overflow-hidden bg-white transition-all ${on ? 'border-orange-400 shadow-md shadow-orange-100' : 'border-gray-200'}`}>
              <a href={`/product/${city}/${encodeURIComponent(a.id)}`} className="block aspect-[4/3] w-full overflow-hidden bg-orange-50">
                {thumb
                  ? <img src={thumb} alt={a.name} loading="lazy" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                  : <div className="w-full h-full flex items-center justify-center text-3xl">{a.emoji || '🎪'}</div>}
              </a>
              <div className="px-2.5 pt-2">
                <p className="text-xs font-semibold text-gray-800 leading-tight line-clamp-2 min-h-[2.4em]">{a.name}</p>
                <p className="text-sm font-bold text-orange-600 mt-0.5 mb-2">{getPrice(a, city)}</p>
              </div>
              <div className="px-2 pb-2">
                <button onClick={() => toggle(a.id)}
                  className={`w-full py-1.5 rounded-xl text-xs font-bold border transition-colors ${on ? 'bg-orange-500 text-white border-orange-500' : 'bg-orange-50 text-orange-600 border-orange-200 hover:bg-orange-100'}`}>
                  {on ? '✓ Added' : '+ Add'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
      {selected.size > 0 && (
        <div className="mt-4 bg-orange-50 border border-orange-100 rounded-2xl px-4 py-3 flex items-center justify-between">
          <span className="text-sm text-orange-700 font-semibold">{selected.size} activit{selected.size > 1 ? 'ies' : 'y'} added, included in your WhatsApp enquiry</span>
          <span className="text-base font-extrabold text-orange-600">+₹{total.toLocaleString('en-IN')}</span>
        </div>
      )}
    </div>
  );
}

/* ─── Add-ons ──────────────────────────────────────────────────────────────── */
function AddOns({ allProducts, city }: { allProducts: Product[]; city: string }) {
  const [selected, setSelected] = useState<Map<string, number>>(new Map());

  // Deduplicate add-on products
  const seen = new Set<string>();
  const addons = allProducts.filter(p => {
    if (p.cat !== 'addons') return false;
    if (seen.has(p.id)) return false;
    seen.add(p.id);
    return true;
  });

  if (!addons.length) return null;

  const setQty = (id: string, qty: number) => {
    setSelected(prev => {
      const next = new Map(prev);
      if (qty <= 0) next.delete(id);
      else next.set(id, qty);
      return next;
    });
  };

  const totalExtra = addons.reduce((sum, a) => {
    const qty = selected.get(a.id) || 0;
    const v = parseFloat(a.city_prices[city] || a.price || '0') || 0;
    return sum + v * qty;
  }, 0);
  const totalQty = Array.from(selected.values()).reduce((s, q) => s + q, 0);

  return (
    <div className="mt-10 border-t border-gray-100 pt-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-extrabold text-gray-800 text-lg">✨ Make it special</h3>
        <span className="text-xs text-gray-400">{addons.length} add-ons · same visit</span>
      </div>
      <div className="flex gap-3 overflow-x-auto pb-2 -mx-4 px-4" style={{ scrollbarWidth: 'none', WebkitOverflowScrolling: 'touch' } as React.CSSProperties}>
        {addons.map(addon => {
          const qty = selected.get(addon.id) || 0;
          const isOn = qty > 0;
          const aPrice = getPrice(addon, city);
          const thumb = toThumbUrl(addon.img);
          return (
            <div
              key={addon.id}
              className={`relative flex-shrink-0 w-36 rounded-2xl border-2 text-left transition-all overflow-hidden ${
                isOn
                  ? 'border-orange-400 shadow-md shadow-orange-100'
                  : 'border-gray-200 bg-white'
              }`}
            >
              {/* Image */}
              <div className="aspect-square w-full overflow-hidden bg-orange-50">
                {thumb ? (
                  <img
                    src={thumb}
                    alt={addon.name}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-3xl">
                    {addon.emoji || '✨'}
                  </div>
                )}
              </div>
              {/* Info */}
              <div className="px-2.5 pt-2 pb-1">
                <p className="text-xs font-semibold text-gray-800 leading-tight line-clamp-2 min-h-[2.4em]">{addon.name}</p>
                <p className="text-sm font-bold text-orange-600 mt-0.5 mb-2">{aPrice}</p>
              </div>
              {/* Quantity control */}
              {isOn ? (
                <div className="flex items-center justify-between px-2 pb-2 gap-1">
                  <button
                    onClick={() => setQty(addon.id, qty - 1)}
                    className="w-7 h-7 rounded-full bg-orange-100 text-orange-600 font-bold text-base flex items-center justify-center hover:bg-orange-200 transition-colors"
                  >−</button>
                  <span className="text-sm font-bold text-gray-800 w-5 text-center">{qty}</span>
                  <button
                    onClick={() => setQty(addon.id, qty + 1)}
                    className="w-7 h-7 rounded-full bg-orange-500 text-white font-bold text-base flex items-center justify-center hover:bg-orange-600 transition-colors"
                  >+</button>
                </div>
              ) : (
                <div className="px-2 pb-2">
                  <button
                    onClick={() => setQty(addon.id, 1)}
                    className="w-full py-1.5 rounded-xl bg-orange-50 border border-orange-200 text-orange-600 text-xs font-bold hover:bg-orange-100 transition-colors"
                  >+ Add</button>
                </div>
              )}
            </div>
          );
        })}
      </div>
      {totalQty > 0 && (
        <div className="mt-4 bg-orange-50 border border-orange-100 rounded-2xl px-4 py-3 flex items-center justify-between">
          <span className="text-sm text-orange-700 font-semibold">
            {totalQty} add-on{totalQty > 1 ? 's' : ''} added
          </span>
          <span className="text-base font-extrabold text-orange-600">
            +₹{totalExtra.toLocaleString('en-IN')} extra
          </span>
        </div>
      )}
    </div>
  );
}

/* ─── Main component ───────────────────────────────────────────────────────── */
export default function ProductContent({ id, initialCity, initialProduct }: { id: string; initialCity?: string; initialProduct?: Product | null }) {
  const [product, setProduct] = useState<Product | null>(initialProduct ?? null);
  const [allProducts, setAllProducts] = useState<Product[]>([]);
  const [similar, setSimilar] = useState<Product[]>([]);
  const [loading, setLoading] = useState(!initialProduct);
  const [bookingOpen, setBookingOpen] = useState(false);
  const [enquireOpen, setEnquireOpen] = useState(false);
  const [cityModalOpen, setCityModalOpen] = useState(false);
  const [actSel, setActSel] = useState<Map<string, number>>(new Map());
  const { city: ctxCity, cityName, setCity } = useCity();

  // Scroll to top on every product page load.
  // Disable the browser's scroll-restoration so the App Router doesn't
  // re-apply the browse page's scroll position after navigation.
  useEffect(() => {
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    // Double-rAF ensures the layout has settled before we force the scroll
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      });
    });
    return () => {
      // Restore automatic scroll restoration when leaving the product page
      if ('scrollRestoration' in history) history.scrollRestoration = 'auto';
    };
  }, [id]);
  // On city-specific product URLs, use the URL city (initialCity) as source of truth
  const city = initialCity || ctxCity;

  // Sync CityContext if URL city differs (so navbar pill updates too)
  useEffect(() => {
    if (initialCity && initialCity !== ctxCity) {
      setCity(initialCity);
    }
  }, [initialCity]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!id) return;
    if (!initialProduct) setLoading(true);
    const decodedId = (() => { try { return decodeURIComponent(id); } catch { return id; } })();
    fetchProducts().then(products => {
      setAllProducts(products);

      // Try exact match first, then decoded, then case-insensitive
      const found = products.find(p => p.id === id)
        || products.find(p => p.id === decodedId)
        || products.find(p => p.id.toLowerCase().trim() === decodedId.toLowerCase().trim());
      setProduct(found || initialProduct || null);
      if (found) saveRecentlyViewed(found.id);

      // Similar products: same category, exclude current, up to 8
      if (found) {
        const others = products.filter(
          p => p.id !== found.id && p.cat === found.cat
        );
        const shuffled = [...others].sort((a, b) => {
          const ha = a.id.split('').reduce((acc, c) => acc * 31 + c.charCodeAt(0), 0);
          const hb = b.id.split('').reduce((acc, c) => acc * 31 + c.charCodeAt(0), 0);
          return ha - hb;
        });
        setSimilar(shuffled.slice(0, 8));
      }

      setLoading(false);
    }).catch(() => {
      setProduct(null);
      setLoading(false);
    });
  }, [id]);

  if (loading) return (
    <div className="max-w-screen-2xl mx-auto px-4 py-12 animate-pulse">
      <div className="max-w-5xl mx-auto grid md:grid-cols-2 gap-8">
        <div className="bg-gray-200 md:rounded-2xl aspect-[4/3] md:aspect-square w-full" />
        <div className="space-y-4">
          <div className="h-8 bg-gray-200 rounded w-3/4" />
          <div className="h-6 bg-gray-200 rounded w-1/2" />
          <div className="h-12 bg-gray-200 rounded" />
        </div>
      </div>
    </div>
  );

  if (!product) return (
    <div className="max-w-screen-2xl mx-auto px-4 py-20 text-center">
      <div className="text-5xl mb-4">😕</div>
      <h1 className="text-2xl font-bold text-gray-700 mb-3">Package not found</h1>
      <p className="text-gray-500 text-sm mb-6">This package may have been updated. Browse all packages below.</p>
      <div className="flex gap-3 justify-center flex-wrap">
        <a href="/birthday-decoration" className="btn-pink inline-flex">Browse Packages</a>
        <a href="https://wa.me/918073552837" className="btn-wa inline-flex">Chat on WhatsApp</a>
      </div>
    </div>
  );

  const price = getPrice(product, city);
  const actText = (() => {
    const chosen = allProducts.filter((a, i, arr) => actSel.has(a.id) && arr.findIndex(x => x.id === a.id) === i);
    if (!chosen.length) return '';
    return '\nAlso add activities: ' + chosen.map(a => `${a.name} (${getPrice(a, city)})`).join(', ');
  })();
  const orig = getOrig(product, city);

  return (
    // On mobile: extra bottom padding for fixed Book Now bar (≈60px) + mobile nav (56px)
    <div className="pb-product-mobile">
      {/* All-categories sticky nav bar */}
      <CategoryBar />
    <div className="max-w-screen-2xl mx-auto md:px-4 py-4 md:py-10">
      {/* Inner content wrapper — constrained for readability on wide screens */}
      <div className="max-w-5xl mx-auto">
      <div className="grid md:grid-cols-2 gap-0 md:gap-8 md:items-start">
        {/* Image: full-bleed on mobile, rounded+clipped on desktop */}
        <div className="md:rounded-2xl md:overflow-hidden">
          <ImageGallery imgs={product.imgs} name={product.name} mobileFullBleed />
        </div>
        <div className="min-w-0 px-4 pt-4 md:px-0 md:pt-0">
          <h1 className="text-2xl md:text-3xl font-extrabold text-gray-800 mb-2">{product.name}</h1>

          {/* Rating row */}
          <div className="flex items-center gap-2 mb-3">
            <span className="ml-auto">
              <ShareButton title={product.name} text={`Check out this party decoration package: ${product.name}`} />
            </span>
          </div>

          <div className="flex items-center gap-3 mb-2">
            <span className="text-3xl font-bold text-orange-600">{price || '—'}</span>
            {orig && orig !== price && <span className="text-gray-400 text-lg line-through">{orig}</span>}
            {product.disc > 0 && <span className="disc-badge">{product.disc}% OFF</span>}
          </div>
          {/* City switcher — tap to change city, price updates live */}
          <button
            onClick={() => setCityModalOpen(true)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-orange-600 border border-orange-200 bg-orange-50 rounded-full px-3 py-1 mb-4 hover:bg-orange-100 transition-colors"
          >
            📍 {cityName} <span className="text-orange-400 text-[10px]">▼ change</span>
          </button>

          {/* Style variants */}
          <StyleVariants product={product} allProducts={allProducts} city={city} />

          {/* Phone + Pincode lead capture */}
          <LeadCapture product={product} city={city} />

          {/* Trust badges */}
          <div className="grid grid-cols-3 gap-2 mb-5">
            {[
              { icon: '⚡', text: 'Same-Day Setup' },
              { icon: '🔒', text: 'Secure Booking' },
              { icon: '💯', text: 'Satisfaction Guarantee' },
            ].map((b, i) => (
              <div key={i} className="flex flex-col items-center text-center bg-orange-50 rounded-xl px-2 py-2.5 border border-orange-100">
                <span className="text-lg mb-0.5">{b.icon}</span>
                <span className="text-[10px] font-semibold text-orange-700 leading-tight">{b.text}</span>
              </div>
            ))}
          </div>

          {/* Desktop CTAs — WhatsApp primary, form secondary */}
          <div className="hidden md:flex flex-col gap-2 mb-6">
            <a
              href={`https://wa.me/${WA_NUM}?text=${encodeURIComponent(`Hi! I want to book: ${product.name}\nCity: ${cityName}\nPrice: ${price || product.price}${actText}`)}`}
              target="_blank" rel="noopener noreferrer"
              className="btn-wa flex items-center justify-center gap-2 py-3.5 text-base font-bold rounded-2xl w-full"
            >
              📲 Book on WhatsApp
            </a>
            <button onClick={() => setBookingOpen(true)}
              className="w-full border border-gray-200 text-gray-500 text-sm py-2.5 rounded-2xl hover:bg-gray-50 transition-colors">
              📋 Prefer a callback? Fill the form
            </button>
          </div>

          {product.incs.length > 0 && (
            <div className="mb-4">
              <h3 className="font-bold text-gray-700 mb-2">✅ What&apos;s Included</h3>
              <ul className="space-y-1">
                {product.incs.map((inc, i) => <li key={i} className="text-sm text-gray-600">{inc}</li>)}
              </ul>
            </div>
          )}

          {product.excs.length > 0 && (
            <div>
              <h3 className="font-bold text-gray-700 mb-2">❌ Not Included</h3>
              <ul className="space-y-1">
                {product.excs.map((exc, i) => <li key={i} className="text-sm text-gray-500">{exc}</li>)}
              </ul>
            </div>
          )}
        </div>
      </div>

      </div>{/* end max-w-5xl inner wrapper */}

      {/* Add-ons — full width below the 2-col layout */}
      <div className="px-4 md:px-0">
      {product.cat !== 'act-artists' && product.cat !== 'addons' && (
        <Activities allProducts={allProducts} city={city} selected={actSel} setSelected={setActSel} />
      )}
      <AddOns allProducts={allProducts} city={city} />
      </div>
      {bookingOpen && <BookingModal product={product} onClose={() => setBookingOpen(false)} mode="book" />}
      {enquireOpen && <BookingModal product={product} onClose={() => setEnquireOpen(false)} mode="enquire" />}
      {cityModalOpen && <CityModal onClose={() => setCityModalOpen(false)} />}

      {/* Mobile sticky bottom bar — WhatsApp primary, form secondary */}
      <div className="fixed bottom-14 left-0 right-0 z-[110] md:hidden bg-white border-t border-gray-200 px-4 shadow-[0_-4px_16px_rgba(0,0,0,0.08)]"
        style={{ paddingTop: '10px', paddingBottom: 'calc(10px + env(safe-area-inset-bottom, 0px))' }}>
        <div className="flex gap-2 max-w-lg mx-auto">
          <button onClick={() => setBookingOpen(true)}
            className="border border-gray-200 text-gray-500 font-semibold py-2.5 text-sm rounded-2xl px-4 hover:bg-gray-50 transition-colors whitespace-nowrap">
            📋 Form
          </button>
          <a
            href={`https://wa.me/${WA_NUM}?text=${encodeURIComponent(`Hi! I want to book: ${product.name}\nCity: ${cityName}\nPrice: ${price || product.price}${actText}`)}`}
            target="_blank" rel="noopener noreferrer"
            className="btn-wa flex-1 flex items-center justify-center gap-2 py-2.5 text-sm font-bold rounded-2xl"
          >
            📲 Book on WhatsApp
          </a>
        </div>
      </div>

      {/* ── Similar Products ── */}
      {similar.length > 0 && (
        <div className="mt-12 border-t border-gray-100 pt-8 px-4 md:px-0">
          <div className="flex items-center justify-between mb-5">
            <h2 className="text-xl font-extrabold text-gray-800">
              ✨ You May Also Like
            </h2>
            <a
              href={`/${SERVICES.find(s => s.cat === product.cat)?.slug || product.cat}`}
              className="text-sm font-semibold text-orange-500 hover:text-orange-700 transition"
            >
              See all →
            </a>
          </div>

          {/* Horizontal scroll on mobile, 4-col grid on desktop */}
          <div className="similar-scroll">
            {similar.map(p => (
              <div key={p.id} className="similar-card-wrap">
                <ProductCard p={p} />
              </div>
            ))}
          </div>

          <style>{`
            .similar-scroll {
              display: grid;
              grid-template-columns: repeat(4, 1fr);
              gap: 16px;
            }
            @media (max-width: 768px) {
              .similar-scroll {
                display: flex;
                overflow-x: auto;
                gap: 12px;
                padding-bottom: 8px;
                scroll-snap-type: x mandatory;
                -webkit-overflow-scrolling: touch;
              }
              .similar-scroll::-webkit-scrollbar { display: none; }
              .similar-card-wrap {
                flex: 0 0 160px;
                scroll-snap-align: start;
              }
            }
          `}</style>
        </div>
      )}

      {/* Recently Viewed */}
      <div className="px-4 md:px-0">
      <RecentlyViewed excludeId={product.id} />
      </div>
    </div>
    </div>
  );
}
