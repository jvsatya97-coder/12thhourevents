'use client';
import Link from 'next/link';
import { useState } from 'react';
import { Product, getPrice, getOrig, getImgFallbacks, toThumbUrl } from '@/lib/products';
import { useCity } from '@/context/CityContext';
import { useCompare } from '@/context/CompareContext';
import WishlistButton from '@/components/WishlistButton';
import BookingModal from '@/components/BookingModal';

// Deterministic "review" count and rating based on product id
function pseudoRating(id: string) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) & 0xffffffff;
  const reviews = 12 + (Math.abs(h) % 89);   // 12–100
  const rating = (4.7 + (Math.abs(h >> 4) % 3) * 0.1).toFixed(1); // 4.7–4.9
  // Show urgency on ~30% of cards (those where hash mod 10 < 3)
  const showUrgency = (Math.abs(h >> 8) % 10) < 3;
  const slots = 1 + (Math.abs(h >> 12) % 4); // 1–4 slots
  return { reviews, rating, showUrgency, slots };
}

export default function ProductCard({ p, priority }: { p: Product; priority?: boolean }) {
  const { city, cityName } = useCity();
  const { add: compareAdd, has: compareHas, items: compareItems } = useCompare();
  const price = getPrice(p, city);
  const orig = getOrig(p, city);
  const { reviews, rating, showUrgency, slots } = pseudoRating(p.id);
  const [imgSrc, setImgSrc] = useState(toThumbUrl(p.img));
  const [fallbackIdx, setFallbackIdx] = useState(0);
  const [imgError, setImgError] = useState(false);
  const inCompare = compareHas(p.id);
  const compareFull = compareItems.length >= 3 && !inCompare;

  const handleImgError = () => {
    const fallbacks = getImgFallbacks(p.img);
    if (fallbackIdx < fallbacks.length) {
      setImgSrc(fallbacks[fallbackIdx]);
      setFallbackIdx(f => f + 1);
    } else {
      setImgError(true);
    }
  };

  const [bookingOpen, setBookingOpen] = useState(false);
  const [enquireOpen, setEnquireOpen] = useState(false);

  const handleBook = (e: React.MouseEvent) => {
    e.preventDefault();
    setBookingOpen(true);
  };

  const handleEnquire = (e: React.MouseEvent) => {
    e.preventDefault();
    setEnquireOpen(true);
  };

  const href = city ? `/product/${city}/${encodeURIComponent(p.id)}` : `/product/${encodeURIComponent(p.id)}`;

  return (
    <>
    {/* Outer wrapper — not a link so buttons inside don't conflict */}
    <div className="card group relative flex flex-col">
      {/* Clickable top area: image + name + price navigates to product */}
      <Link href={href} className="block flex-1">
        {/* Image */}
        <div className="relative overflow-hidden" style={{ aspectRatio: '1/1' }}>
          {imgSrc && !imgError ? (
            <img
              src={imgSrc}
              alt={p.name}
              className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-300"
              loading={priority ? 'eager' : 'lazy'}
              fetchPriority={priority ? 'high' : 'auto'}
              decoding={priority ? 'sync' : 'async'}
              referrerPolicy="no-referrer"
              onError={handleImgError}
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-orange-100 to-amber-100 flex flex-col items-center justify-center gap-1">
              <span className="text-5xl">{p.emoji}</span>
              <span className="text-xs text-orange-400 font-medium">View Package</span>
            </div>
          )}
          {/* Discount badge */}
          {p.disc > 0 && (
            <div className="absolute top-2 left-2 disc-badge">{p.disc}% OFF</div>
          )}
          {/* Wishlist heart — WishlistButton already calls e.stopPropagation() */}
          <WishlistButton id={p.id} />
          {/* Category chip */}
          {p.sub && (
            <div className="absolute bottom-2 left-2 bg-black/50 backdrop-blur-sm text-white text-[10px] font-medium px-2 py-0.5 rounded-full">
              {p.sub}
            </div>
          )}
          {/* Multiple images indicator */}
          {p.imgs.length > 1 && (
            <div className="absolute bottom-2 right-2 bg-black/60 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full">
              📷 {p.imgs.length}
            </div>
          )}
          {/* Urgency badge */}
          {showUrgency && (
            <div className="absolute top-2 right-2 bg-red-500 text-white text-[9px] font-bold px-1.5 py-0.5 rounded-full animate-pulse">
              🔥 {slots} left
            </div>
          )}
        </div>

        {/* Content — name + rating + price */}
        <div className="p-3 md:p-4 pb-2">
          <h3 className="font-semibold text-gray-800 text-sm leading-tight mb-1.5 line-clamp-2">{p.name}</h3>

          {/* Star rating row */}
          <div className="flex items-center gap-1 mb-2">
            <span className="text-orange-400 text-xs">{'★'.repeat(5)}</span>
            <span className="text-xs font-semibold text-gray-700">{rating}</span>
            <span className="text-xs text-gray-400">({reviews})</span>
          </div>

          {/* Price row */}
          <div className="flex items-center gap-2">
            <span className="font-bold text-orange-600 text-base md:text-lg">{price || '—'}</span>
            {orig && orig !== price && <span className="text-gray-400 text-xs line-through">{orig}</span>}
          </div>
        </div>
      </Link>

      {/* Buttons — outside the Link so taps work cleanly on mobile */}
      <div className="px-3 md:px-4 pb-3">
        <div className="flex gap-2 mb-2">
          <button onClick={() => setEnquireOpen(true)}
            className="flex-1 border-2 border-orange-400 text-orange-500 font-semibold text-xs py-2 rounded-xl hover:bg-orange-50 transition-colors text-center">
            💬 Enquire
          </button>
          <button onClick={() => setBookingOpen(true)}
            className="flex-1 btn-pink text-xs py-2 text-center">
            📋 Book
          </button>
        </div>
        {/* Compare button */}
        <button
          onClick={() => { if (!compareFull) compareAdd(p); }}
          disabled={compareFull}
          className={`w-full text-xs font-semibold py-1.5 rounded-xl border transition-colors ${
            inCompare
              ? 'bg-orange-600 text-white border-orange-600'
              : compareFull
              ? 'bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed'
              : 'border-orange-300 text-orange-600 hover:bg-orange-50'
          }`}
        >
          {inCompare ? '✓ Added to Compare' : compareFull ? 'Compare full (3/3)' : '⚖️ Compare'}
        </button>
      </div>
    </div>

    {bookingOpen && <BookingModal product={p} onClose={() => setBookingOpen(false)} mode="book" />}
    {enquireOpen && <BookingModal product={p} onClose={() => setEnquireOpen(false)} mode="enquire" />}
    </>
  );
}
