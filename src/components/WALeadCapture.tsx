'use client';
import { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { CITIES, LEADS_URL } from '@/lib/config';
import { getStoredUtm } from '@/lib/products';
import { trackLead } from '@/lib/tracking';

// ── Global singleton so any component can trigger the popup ─────────────────
type PopupTrigger = {
  waText: string;      // pre-filled WhatsApp message
  source: string;      // e.g. 'wa-float', 'wa-chat', 'wa-quick-reply'
  label?: string;      // human-readable label for the quick reply
};

type Listener = (trigger: PopupTrigger) => void;
const listeners: Listener[] = [];

export function triggerWACapture(opts: PopupTrigger) {
  listeners.forEach(fn => fn(opts));
}

// ── Helpers ─────────────────────────────────────────────────────────────────
function submitWALead(payload: Record<string, string>) {
  try {
    const cb = `_wacap_${Date.now()}`;
    const script = document.createElement('script');
    (window as Record<string, unknown>)[cb] = () => {
      delete (window as Record<string, unknown>)[cb];
      if (script.parentNode) script.parentNode.removeChild(script);
    };
    const params = new URLSearchParams({ action: 'createLead', ...payload, callback: cb });
    script.src = `${LEADS_URL}?${params.toString()}&t=${Date.now()}`;
    script.onerror = () => {
      delete (window as Record<string, unknown>)[cb];
      // Store in localStorage as fallback
      try {
        const key = 'pending_leads';
        const existing = JSON.parse(localStorage.getItem(key) || '[]');
        existing.push({ ...payload, savedAt: new Date().toISOString() });
        localStorage.setItem(key, JSON.stringify(existing));
      } catch { /* ignore */ }
    };
    document.head.appendChild(script);
  } catch { /* silent fail — WA still opens */ }
}

// ── Main component ───────────────────────────────────────────────────────────
export default function WALeadCapture() {
  const [mounted, setMounted] = useState(false);
  const [trigger, setTrigger] = useState<PopupTrigger | null>(null);
  const [form, setForm] = useState({ name: '', phone: '', city: '', userType: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const softCapturedRef = useRef(false);
  const formSubmittedRef = useRef(false); // prevents soft-capture duplicate on submit

  useEffect(() => {
    setMounted(true);
    // Try to guess city from session storage (set by CityContext)
    try {
      const stored = sessionStorage.getItem('12he_city') || localStorage.getItem('12he_city') || '';
      if (stored) setForm(f => ({ ...f, city: stored }));
    } catch { /* ignore */ }
  }, []);

  const handleTrigger = useCallback((t: PopupTrigger) => {
    setTrigger(t);
    setForm(f => ({ ...f, name: '', phone: '', userType: '' }));
    setErrors({});
    setLoading(false);
    softCapturedRef.current = false;
    formSubmittedRef.current = false;
  }, []);

  useEffect(() => {
    listeners.push(handleTrigger);
    return () => {
      const idx = listeners.indexOf(handleTrigger);
      if (idx > -1) listeners.splice(idx, 1);
    };
  }, [handleTrigger]);

  // Soft capture — fires only when popup is closed WITHOUT submitting
  // We store the latest phone/name in a ref so close() can read it
  const latestPhoneRef = useRef('');
  const latestNameRef = useRef('');

  const trySoftCaptureOnClose = () => {
    if (softCapturedRef.current) return;    // already captured
    if (formSubmittedRef.current) return;   // user submitted — full lead already saved
    const phone = latestPhoneRef.current;
    const name = latestNameRef.current;
    const digits = phone.replace(/\D/g, '').slice(-10);
    if (!/^[6-9]\d{9}$/.test(digits)) return; // not a valid phone — nothing to capture
    softCapturedRef.current = true;
    const utms = getStoredUtm();
    const cityName = CITIES.find(c => c.slug === form.city)?.name || form.city || '';
    submitWALead({
      name: name.trim() || '(not provided)',
      phone: digits,
      city: form.city || '',
      product: trigger?.label || 'WhatsApp Enquiry',
      source: 'soft-capture',
      notes: `Typed phone in WA popup but closed without submitting (${trigger?.source || 'wa-button'}). City: ${cityName}`,
      ...utms,
    });
  };

  const close = () => {
    trySoftCaptureOnClose(); // capture if user typed phone but is now closing
    setTrigger(null);
  };

  const validate = () => {
    const e: Record<string, string> = {};
    if (!form.name.trim()) e.name = 'Please enter your name';
    const digits = form.phone.replace(/\D/g, '').slice(-10);
    if (!/^[6-9]\d{9}$/.test(digits)) e.phone = 'Enter a valid 10-digit number';
    return e;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const errs = validate();
    if (Object.keys(errs).length) { setErrors(errs); return; }

    setLoading(true);
    formSubmittedRef.current = true; // prevent soft-capture from also firing

    const digits = form.phone.replace(/\D/g, '').slice(-10);
    const utms = getStoredUtm();
    const cityName = CITIES.find(c => c.slug === form.city)?.name || form.city || 'Not specified';

    const payload: Record<string, string> = {
      name: form.name.trim(),
      phone: digits,
      city: form.city || '',
      product: trigger?.label || 'WhatsApp Enquiry',
      source: 'whatsapp-direct',
      notes: `Via WhatsApp chat widget (${trigger?.source || 'wa-button'}). City: ${cityName}. User type: ${form.userType || 'not specified'}`,
      ...utms,
    };

    submitWALead(payload);

    // Fire Google Ads conversion — user submitted name+phone, treat as a lead
    trackLead({
      productName: trigger?.label || 'WhatsApp Enquiry',
      source: 'enquire',
      phone: digits,
      name: form.name.trim(),
    });

    // Open WhatsApp immediately — don't wait for GAS
    const DEFAULT_WA_TEXT = `Hello! 👋 Welcome to 12th Hour EVENTS – Favourite Party Planners.\n\nThank you for considering us for your special occasion! ❤️\n\nWe specialize in both stunning Event Decorations 🎨 and fun Kids & Party Activities 🎪 — so you can get everything under one roof!\n\nWe serve multiple cities across India.\n\nLet's plan something beautiful together! ✨\n\nMay we know a few details?\n\n1. What are you looking for?\n   ☐ Decoration\n   ☐ Activities (games, entertainers, etc.)\n   ☐ Both Decoration + Activities\n2. Occasion:\n3. Event Date:\n4. City & Location:\n5. Any specific preferences:`;
    const waUrl = `https://wa.me/918073552837?text=${encodeURIComponent(trigger?.waText || DEFAULT_WA_TEXT)}`;
    window.open(waUrl, '_blank');

    setLoading(false);
    setTrigger(null);
  };

  // Skip capture for returning users who already submitted a lead recently
  // (checked via localStorage flag set by BookingModal)
  const skipCapture = () => {
    if (!trigger) return;
    const waUrl = `https://wa.me/918073552837?text=${encodeURIComponent(trigger.waText)}`;
    window.open(waUrl, '_blank');
    setTrigger(null);
  };

  if (!mounted || !trigger) return null;

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center sm:p-4"
      onClick={close}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
      <div
        className="relative bg-white rounded-t-3xl sm:rounded-2xl w-full sm:max-w-sm shadow-2xl overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        {/* Green WhatsApp header */}
        <div className="bg-[#075e54] px-5 py-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center text-xl flex-shrink-0">🎉</div>
          <div className="flex-1">
            <p className="text-white font-bold text-sm">12th Hour Events</p>
            <p className="text-orange-200 text-xs flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-green-400 inline-block" />
              Chat on WhatsApp
            </p>
          </div>
          <button onClick={close} className="text-white/60 hover:text-white text-lg w-8 h-8 flex items-center justify-center rounded-full hover:bg-white/10 transition">✕</button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="px-5 py-5 space-y-4">
          <div>
            <p className="text-sm font-bold text-gray-700 mb-0.5">Quick details before we connect 👇</p>
            <p className="text-xs text-gray-400">So our team can follow up if WhatsApp drops</p>
          </div>

          {/* User type filter — stops vendor inquiries */}
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-2">I am looking to… <span className="text-red-400">*</span></label>
            <div className="grid grid-cols-2 gap-2">
              {[
                { value: 'customer', label: '🎉 Book a decoration', desc: 'For my event' },
                { value: 'vendor',   label: '🏢 Offer services',    desc: 'As a vendor/supplier' },
              ].map(opt => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setForm(f => ({ ...f, userType: opt.value }))}
                  className={`text-left px-3 py-2.5 rounded-xl border-2 transition-all ${
                    form.userType === opt.value
                      ? opt.value === 'customer'
                        ? 'border-green-500 bg-green-50'
                        : 'border-orange-400 bg-orange-50'
                      : 'border-gray-200 hover:border-gray-300'
                  }`}
                >
                  <div className="text-xs font-bold text-gray-800">{opt.label}</div>
                  <div className="text-[10px] text-gray-500 mt-0.5">{opt.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Vendor message — shown instead of rest of form */}
          {form.userType === 'vendor' && (
            <div className="bg-orange-50 border border-orange-200 rounded-xl px-4 py-3 text-center">
              <p className="text-sm font-bold text-orange-700 mb-1">Thanks for your interest!</p>
              <p className="text-xs text-orange-600 leading-relaxed">
                We&apos;re not onboarding new vendors right now. We&apos;ll reach out when we expand to your area.
              </p>
            </div>
          )}

          {/* Rest of form — only shown for customers */}
          {form.userType === 'customer' && <>

          {/* Name */}
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1.5">Your Name <span className="text-red-400">*</span></label>
            <input
              autoFocus
              value={form.name}
              onChange={e => { latestNameRef.current = e.target.value; setForm(f => ({ ...f, name: e.target.value })); setErrors(er => ({ ...er, name: '' })); }}
              placeholder="Enter your name"
              className={`w-full border-2 rounded-xl px-4 py-2.5 text-sm focus:outline-none transition-colors ${errors.name ? 'border-red-300 bg-red-50' : 'border-gray-200 focus:border-green-500'}`}
            />
            {errors.name && <p className="text-red-500 text-xs mt-1">{errors.name}</p>}
          </div>

          {/* Phone */}
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1.5">Phone Number <span className="text-red-400">*</span></label>
            <input
              value={form.phone}
              onChange={e => { latestPhoneRef.current = e.target.value; setForm(f => ({ ...f, phone: e.target.value })); setErrors(er => ({ ...er, phone: '' })); }}
              placeholder="10-digit mobile number"
              type="tel" inputMode="numeric" maxLength={13}
              className={`w-full border-2 rounded-xl px-4 py-2.5 text-sm focus:outline-none transition-colors ${errors.phone ? 'border-red-300 bg-red-50' : 'border-gray-200 focus:border-green-500'}`}
            />
            {errors.phone && <p className="text-red-500 text-xs mt-1">{errors.phone}</p>}
          </div>

          {/* City */}
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1.5">Your City</label>
            <select
              value={form.city}
              onChange={e => setForm(f => ({ ...f, city: e.target.value }))}
              className="w-full border-2 border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-green-500 bg-white"
            >
              <option value="">Select city</option>
              {CITIES.map(c => <option key={c.slug} value={c.slug}>{c.name}</option>)}
            </select>
          </div>

          {/* Submit */}
          <button
            type="submit"
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl font-bold text-white text-base transition-all"
            style={{ background: '#25d366' }}
          >
            {loading ? '⏳ Saving...' : (
              <>
                <svg viewBox="0 0 24 24" width="20" height="20" fill="white">
                  <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
                </svg>
                Open WhatsApp
              </>
            )}
          </button>

          {/* Skip link */}
          <button
            type="button"
            onClick={skipCapture}
            className="w-full text-center text-xs text-gray-400 hover:text-gray-600 py-1 transition-colors"
          >
            Skip and open WhatsApp directly →
          </button>

          </> /* end customer-only section */}

          {/* No selection yet — show a prompt */}
          {!form.userType && (
            <p className="text-center text-xs text-gray-400">👆 Please select an option above to continue</p>
          )}

        </form>
      </div>
    </div>,
    document.body
  );
}
