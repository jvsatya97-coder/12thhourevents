'use client';
import { useState, useRef, useEffect, useCallback } from 'react';

// Extend Window to include Google Maps types
declare global {
  interface Window {
    google?: {
      maps: {
        places: {
          Autocomplete: new (
            input: HTMLInputElement,
            options?: { types?: string[]; fields?: string[] }
          ) => {
            addListener: (event: string, handler: () => void) => void;
            getPlace: () => { formatted_address?: string; name?: string };
          };
        };
      };
    };
    initGoogleMapsPlaces?: () => void;
  }
}

const ADMIN_PIN = '12he2024';

const SERVICE_ITEMS = [
  'Birthday Decoration - Basic',
  'Birthday Decoration - Standard',
  'Birthday Decoration - Premium',
  'Birthday Decoration - Luxury',
  'Wall Decor Setup',
  'Ring Decor Setup',
  'Balloon Arch',
  'Balloon Ceiling',
  'Balloon Bouquet',
  'Theme Decoration',
  'Anniversary Decoration - Romantic',
  'Rose Setup',
  'Candle Setup',
  'Flower Wall',
  'Baby Shower Decoration',
  'Welcome Baby Decoration',
  'Bachelorette Decoration',
  'Kids Activities Package',
  'Bounce House',
  'Face Painting',
  'Magician',
  'DJ & Sound',
  'Photography',
  'Catering',
  'Cake',
  'Custom Item',
];

type LineItem = {
  id: string;
  description: string;
  qty: number;
  rate: number;
};

// ── Google Maps Places hook ──────────────────────────────────────
const MAPS_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_KEY || '';

function usePlacesAutocomplete(
  inputRef: React.RefObject<HTMLInputElement | null>,
  onSelect: (address: string) => void
) {
  const [mapsLoaded, setMapsLoaded] = useState(false);

  // Load the Google Maps script once
  useEffect(() => {
    if (!MAPS_KEY) return;
    if (window.google?.maps?.places) { setMapsLoaded(true); return; }

    const existing = document.getElementById('gm-places-script');
    if (existing) {
      // Script already added; wait for callback
      window.initGoogleMapsPlaces = () => setMapsLoaded(true);
      return;
    }

    window.initGoogleMapsPlaces = () => setMapsLoaded(true);
    const script = document.createElement('script');
    script.id = 'gm-places-script';
    script.src = `https://maps.googleapis.com/maps/api/js?key=${MAPS_KEY}&libraries=places&callback=initGoogleMapsPlaces`;
    script.async = true;
    script.defer = true;
    document.head.appendChild(script);
  }, []);

  // Attach autocomplete once the script is ready and input exists
  useEffect(() => {
    if (!mapsLoaded || !inputRef.current || !window.google) return;
    const ac = new window.google.maps.places.Autocomplete(inputRef.current, {
      types: ['establishment', 'geocode'],
      fields: ['formatted_address', 'name'],
    });
    ac.addListener('place_changed', () => {
      const place = ac.getPlace();
      const full = [place.name, place.formatted_address].filter(Boolean).join(', ');
      onSelect(full || '');
    });
  }, [mapsLoaded, inputRef, onSelect]);

  return mapsLoaded;
}

const makeId = () => Math.random().toString(36).slice(2, 8);

const emptyItem = (): LineItem => ({ id: makeId(), description: '', qty: 1, rate: 0 });

function formatINR(n: number) {
  return '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
}

export default function InvoiceClient() {
  const [pin, setPin] = useState('');
  const [authed, setAuthed] = useState(false);
  const [pinError, setPinError] = useState(false);
  const [showPreview, setShowPreview] = useState(false);

  // Form state
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [eventTime, setEventTime] = useState('');
  const [eventVenue, setEventVenue] = useState('');
  const [eventCity, setEventCity] = useState('');
  const [invoiceNo, setInvoiceNo] = useState(() => 'INV-' + Date.now().toString().slice(-6));
  const [invoiceDate, setInvoiceDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [items, setItems] = useState<LineItem[]>([emptyItem()]);
  const [advance, setAdvance] = useState('');
  const [notes, setNotes] = useState('');
  const [agentName, setAgentName] = useState('Satya');

  const printRef = useRef<HTMLDivElement>(null);
  const venueInputRef = useRef<HTMLInputElement>(null);

  // Stable callback for place selection
  const handlePlaceSelect = useCallback((address: string) => {
    setEventVenue(address);
  }, []);

  const mapsLoaded = usePlacesAutocomplete(venueInputRef, handlePlaceSelect);

  const subtotal = items.reduce((s, i) => s + i.qty * i.rate, 0);
  const advanceNum = parseFloat(advance) || 0;
  const balance = subtotal - advanceNum;

  const addItem = () => setItems(prev => [...prev, emptyItem()]);
  const removeItem = (id: string) => setItems(prev => prev.filter(i => i.id !== id));
  const updateItem = (id: string, field: keyof LineItem, value: string | number) => {
    setItems(prev => prev.map(i => i.id === id ? { ...i, [field]: value } : i));
  };

  const handlePrint = () => {
    const name = clientName.trim() || 'Client';
    const no = invoiceNo.trim() || 'INV';
    const fmtDate = (d: string) => {
      if (!d) return '—';
      return new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
    };
    const fmtTime = (t: string) => {
      if (!t) return '';
      const [h, m] = t.split(':').map(Number);
      const ampm = h >= 12 ? 'PM' : 'AM';
      return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${ampm}`;
    };

    const rows = items.filter(i => i.description || i.rate).map((item, idx) => `
      <tr>
        <td style="padding:10px 12px;color:#9ca3af;font-size:12px;border-bottom:1px solid #f3f4f6">${idx + 1}</td>
        <td style="padding:10px 12px;color:#374151;border-bottom:1px solid #f3f4f6">${item.description || '—'}</td>
        <td style="padding:10px 12px;text-align:center;color:#6b7280;border-bottom:1px solid #f3f4f6">${item.qty}</td>
        <td style="padding:10px 12px;text-align:right;color:#6b7280;border-bottom:1px solid #f3f4f6">₹${item.rate.toLocaleString('en-IN')}</td>
        <td style="padding:10px 12px;text-align:right;font-weight:600;color:#1f2937;border-bottom:1px solid #f3f4f6">₹${(item.qty * item.rate).toLocaleString('en-IN')}</td>
      </tr>`).join('');

    const advanceNum = parseFloat(advance) || 0;
    const bal = subtotal - advanceNum;
    const balColor = bal > 0 ? '#dc2626' : bal < 0 ? '#16a34a' : '#374151';
    const balBg = bal > 0 ? '#fef2f2' : bal < 0 ? '#f0fdf4' : '#f9fafb';

    const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>12HE-Invoice-${name.replace(/\s+/g,'-')}-${no}</title>
  <style>
    * { margin:0; padding:0; box-sizing:border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif; background:#fff; color:#1f2937; }
    @page { margin: 15mm; size: A4; }
  </style>
</head>
<body>
  <div style="max-width:720px;margin:0 auto;background:#fff;">
    <!-- Header -->
    <div style="background:linear-gradient(135deg,#f97316,#ef4444);padding:32px;color:#fff;border-radius:0 0 0 0;">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;">
        <div>
          <div style="font-size:22px;font-weight:800;letter-spacing:-0.5px;">🎉 12th Hour Events</div>
          <div style="font-size:13px;margin-top:4px;color:rgba(255,255,255,0.8);">Premium Party Decoration Experts</div>
          <div style="font-size:11px;margin-top:10px;color:rgba(255,255,255,0.7);line-height:1.8;">
            📞 +91 80735 52837<br>
            📧 12thhourevents@gmail.com<br>
            🌐 12thhourevents.in
          </div>
        </div>
        <div style="text-align:right;">
          <div style="font-size:11px;text-transform:uppercase;letter-spacing:1px;color:rgba(255,255,255,0.7);font-weight:600;">Invoice</div>
          <div style="font-size:20px;font-weight:800;margin-top:4px;">${no}</div>
          <div style="font-size:11px;color:rgba(255,255,255,0.7);margin-top:4px;">Date: ${fmtDate(invoiceDate)}</div>
        </div>
      </div>
    </div>

    <div style="padding:32px;">
      <!-- Client + Event -->
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:24px;margin-bottom:28px;">
        <div>
          <div style="font-size:10px;font-weight:700;color:#9ca3af;text-transform:uppercase;letter-spacing:1px;margin-bottom:8px;">Bill To</div>
          <div style="font-size:15px;font-weight:700;color:#1f2937;">${clientName || '—'}</div>
          ${clientPhone ? `<div style="font-size:13px;color:#4b5563;margin-top:3px;">📞 ${clientPhone}</div>` : ''}
          ${clientEmail ? `<div style="font-size:13px;color:#4b5563;">📧 ${clientEmail}</div>` : ''}
        </div>
        <div>
          <div style="font-size:10px;font-weight:700;color:#9ca3af;text-transform:uppercase;letter-spacing:1px;margin-bottom:8px;">Event Details</div>
          ${eventDate ? `<div style="font-size:13px;color:#374151;">📅 ${fmtDate(eventDate)}${eventTime ? `, ${fmtTime(eventTime)}` : ''}</div>` : ''}
          ${eventCity ? `<div style="font-size:13px;color:#374151;margin-top:2px;">📍 ${eventCity}</div>` : ''}
          ${eventVenue ? `<div style="font-size:12px;color:#6b7280;margin-top:2px;">${eventVenue}</div>` : ''}
        </div>
      </div>

      <!-- Items table -->
      <table style="width:100%;border-collapse:collapse;margin-bottom:24px;">
        <thead>
          <tr style="background:#fff7ed;">
            <th style="text-align:left;padding:9px 12px;font-size:11px;font-weight:700;color:#c2410c;text-transform:uppercase;letter-spacing:0.5px;">#</th>
            <th style="text-align:left;padding:9px 12px;font-size:11px;font-weight:700;color:#c2410c;text-transform:uppercase;letter-spacing:0.5px;">Description</th>
            <th style="text-align:center;padding:9px 12px;font-size:11px;font-weight:700;color:#c2410c;text-transform:uppercase;letter-spacing:0.5px;">Qty</th>
            <th style="text-align:right;padding:9px 12px;font-size:11px;font-weight:700;color:#c2410c;text-transform:uppercase;letter-spacing:0.5px;">Rate</th>
            <th style="text-align:right;padding:9px 12px;font-size:11px;font-weight:700;color:#c2410c;text-transform:uppercase;letter-spacing:0.5px;">Amount</th>
          </tr>
        </thead>
        <tbody>${rows || '<tr><td colspan="5" style="text-align:center;padding:16px;color:#9ca3af;font-size:13px;">No items</td></tr>'}</tbody>
      </table>

      <!-- Totals -->
      <div style="display:flex;justify-content:flex-end;margin-bottom:24px;">
        <div style="width:260px;">
          <div style="display:flex;justify-content:space-between;padding:6px 0;font-size:13px;border-bottom:1px solid #f3f4f6;">
            <span style="color:#6b7280;">Subtotal</span>
            <span style="font-weight:600;color:#374151;">₹${subtotal.toLocaleString('en-IN')}</span>
          </div>
          <div style="display:flex;justify-content:space-between;padding:6px 0;font-size:13px;">
            <span style="color:#6b7280;">Advance Paid</span>
            <span style="font-weight:600;color:#16a34a;">− ₹${advanceNum.toLocaleString('en-IN')}</span>
          </div>
          <div style="display:flex;justify-content:space-between;padding:10px 12px;font-size:15px;font-weight:800;background:${balBg};border-radius:10px;margin-top:4px;">
            <span style="color:${balColor};">Balance Due</span>
            <span style="color:${balColor};">₹${Math.abs(bal).toLocaleString('en-IN')}${bal < 0 ? ' (Extra)' : ''}</span>
          </div>
        </div>
      </div>

      ${notes ? `
      <div style="background:#eff6ff;border-radius:10px;padding:16px;margin-bottom:24px;">
        <div style="font-size:10px;font-weight:700;color:#1d4ed8;text-transform:uppercase;letter-spacing:1px;margin-bottom:6px;">Notes</div>
        <div style="font-size:13px;color:#1e40af;white-space:pre-wrap;">${notes}</div>
      </div>` : ''}

      <!-- Footer -->
      <div style="border-top:1px solid #f3f4f6;padding-top:16px;text-align:center;">
        <div style="font-size:12px;color:#9ca3af;">Thank you for choosing 12th Hour Events!</div>
        <div style="font-size:11px;color:#d1d5db;margin-top:4px;">For support: WhatsApp +91 80735 52837 · 12thhourevents@gmail.com</div>
        <div style="display:inline-block;background:#fff7ed;color:#ea580c;font-size:11px;font-weight:600;padding:6px 14px;border-radius:999px;margin-top:10px;">🎉 12thhourevents.in</div>
      </div>
    </div>
  </div>
  <script>window.onload = function(){ document.title = "12HE-Invoice-${name.replace(/\s+/g,'-')}-${no}"; window.print(); };</script>
</body>
</html>`;

    const win = window.open('', '_blank');
    if (win) {
      win.document.write(html);
      win.document.close();
    }
  };

  // ── PIN screen ─────────────────────────────────────────────────
  if (!authed) return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-lg p-8 w-full max-w-sm text-center">
        <div className="text-4xl mb-3">🔐</div>
        <h1 className="text-xl font-bold text-gray-800 mb-1">Invoice Creator</h1>
        <p className="text-sm text-gray-500 mb-6">12th Hour Events</p>
        <input
          type="password"
          placeholder="Enter PIN"
          value={pin}
          onChange={e => { setPin(e.target.value); setPinError(false); }}
          onKeyDown={e => { if (e.key === 'Enter') { if (pin === ADMIN_PIN) setAuthed(true); else setPinError(true); } }}
          className="w-full border border-gray-300 rounded-xl px-4 py-3 text-center text-lg tracking-widest outline-none focus:border-orange-400 mb-3"
        />
        {pinError && <p className="text-red-500 text-sm mb-3">Wrong PIN</p>}
        <button
          onClick={() => { if (pin === ADMIN_PIN) setAuthed(true); else setPinError(true); }}
          className="w-full bg-orange-500 hover:bg-orange-600 text-white font-bold py-3 rounded-xl transition"
        >
          Enter
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-gray-50 pb-24">
      {/* Header */}
      <div className="bg-white border-b border-gray-200 sticky top-0 z-10 px-4 py-3 flex items-center justify-between">
        <div>
          <h1 className="font-bold text-gray-800">🧾 Invoice Creator</h1>
          <p className="text-xs text-gray-400">12th Hour Events</p>
        </div>
        <div className="flex gap-2">
          <a href="/admin/quotation" className="text-xs font-bold px-3 py-2 rounded-xl bg-purple-50 text-purple-700 border border-purple-200">
            💬 Quote
          </a>
          <a href="/admin/leads" className="text-xs font-bold px-3 py-2 rounded-xl bg-blue-50 text-blue-600 border border-blue-200">
            📊 CRM
          </a>
          <a href="/admin" className="text-xs font-bold px-3 py-2 rounded-xl bg-gray-100 text-gray-600 border border-gray-200">
            ⚙️ Admin
          </a>
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 py-5 space-y-5">

        {/* Invoice Meta */}
        <div className="bg-white rounded-2xl p-5 shadow-sm space-y-4">
          <h2 className="font-bold text-gray-700 text-sm uppercase tracking-wide">📋 Invoice Details</h2>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-gray-500 font-semibold block mb-1">Invoice No.</label>
              <input
                value={invoiceNo}
                onChange={e => setInvoiceNo(e.target.value)}
                className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm outline-none focus:border-orange-400"
              />
            </div>
            <div>
              <label className="text-xs text-gray-500 font-semibold block mb-1">Invoice Date</label>
              <input
                type="date"
                value={invoiceDate}
                onChange={e => setInvoiceDate(e.target.value)}
                className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm outline-none focus:border-orange-400"
              />
            </div>
          </div>
          <div>
            <label className="text-xs text-gray-500 font-semibold block mb-1">Booked By (Agent)</label>
            <select
              value={agentName}
              onChange={e => setAgentName(e.target.value)}
              className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm outline-none focus:border-orange-400 bg-white"
            >
              <option>Satya</option>
              <option>Mahesh</option>
              <option>Chaitanya</option>
            </select>
          </div>
        </div>

        {/* Client Details */}
        <div className="bg-white rounded-2xl p-5 shadow-sm space-y-4">
          <h2 className="font-bold text-gray-700 text-sm uppercase tracking-wide">👤 Client Details</h2>
          <div>
            <label className="text-xs text-gray-500 font-semibold block mb-1">Client Name *</label>
            <input
              placeholder="Full name"
              value={clientName}
              onChange={e => setClientName(e.target.value)}
              className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm outline-none focus:border-orange-400"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-gray-500 font-semibold block mb-1">Phone *</label>
              <input
                placeholder="+91 XXXXX XXXXX"
                value={clientPhone}
                onChange={e => setClientPhone(e.target.value)}
                className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm outline-none focus:border-orange-400"
              />
            </div>
            <div>
              <label className="text-xs text-gray-500 font-semibold block mb-1">Email</label>
              <input
                placeholder="optional"
                value={clientEmail}
                onChange={e => setClientEmail(e.target.value)}
                className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm outline-none focus:border-orange-400"
              />
            </div>
          </div>
        </div>

        {/* Event Details */}
        <div className="bg-white rounded-2xl p-5 shadow-sm space-y-4">
          <h2 className="font-bold text-gray-700 text-sm uppercase tracking-wide">🎉 Event Details</h2>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-gray-500 font-semibold block mb-1">Event Date *</label>
              <input
                type="date"
                value={eventDate}
                onChange={e => setEventDate(e.target.value)}
                className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm outline-none focus:border-orange-400"
              />
            </div>
            <div>
              <label className="text-xs text-gray-500 font-semibold block mb-1">Event Time</label>
              <input
                type="time"
                value={eventTime}
                onChange={e => setEventTime(e.target.value)}
                className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm outline-none focus:border-orange-400"
              />
            </div>
          </div>
          <div>
            <label className="text-xs text-gray-500 font-semibold block mb-1">City</label>
            <input
              placeholder="Delhi / Hyderabad…"
              value={eventCity}
              onChange={e => setEventCity(e.target.value)}
              className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm outline-none focus:border-orange-400"
            />
          </div>
          <div>
            <label className="text-xs text-gray-500 font-semibold block mb-1">
              📍 Venue / Location
              {MAPS_KEY && (
                <span className="ml-2 text-orange-400 font-normal">
                  {mapsLoaded ? '— search enabled' : '— loading maps…'}
                </span>
              )}
            </label>
            <div className="relative">
              <input
                ref={venueInputRef}
                placeholder={mapsLoaded ? 'Search venue or address…' : 'Hotel name, flat address, etc.'}
                value={eventVenue}
                onChange={e => setEventVenue(e.target.value)}
                className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm outline-none focus:border-orange-400 pr-8"
              />
              {eventVenue && (
                <button
                  type="button"
                  onClick={() => setEventVenue('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-xs"
                  title="Clear"
                >✕</button>
              )}
            </div>
            {eventVenue && (
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(eventVenue)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs text-orange-500 hover:text-orange-700 mt-1"
              >
                🗺️ Open in Google Maps
              </a>
            )}
          </div>
        </div>

        {/* Line Items */}
        <div className="bg-white rounded-2xl p-5 shadow-sm space-y-3">
          <h2 className="font-bold text-gray-700 text-sm uppercase tracking-wide">📦 Services / Items</h2>

          {items.map((item, idx) => (
            <div key={item.id} className="border border-gray-100 rounded-xl p-3 space-y-2 bg-gray-50">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-gray-400">Item {idx + 1}</span>
                {items.length > 1 && (
                  <button onClick={() => removeItem(item.id)} className="text-red-400 hover:text-red-600 text-sm">✕</button>
                )}
              </div>
              <div>
                <label className="text-xs text-gray-500 block mb-1">Description</label>
                <select
                  value={item.description}
                  onChange={e => updateItem(item.id, 'description', e.target.value)}
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-orange-400 bg-white"
                >
                  <option value="">Select or type below…</option>
                  {SERVICE_ITEMS.map(s => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
                {/* Free-text override */}
                <input
                  placeholder="Or type custom description…"
                  value={item.description.length && !SERVICE_ITEMS.includes(item.description) ? item.description : ''}
                  onChange={e => updateItem(item.id, 'description', e.target.value)}
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-orange-400 mt-1.5"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-xs text-gray-500 block mb-1">Qty</label>
                  <input
                    type="number"
                    min="1"
                    value={item.qty}
                    onChange={e => updateItem(item.id, 'qty', parseInt(e.target.value) || 1)}
                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-orange-400 text-center"
                  />
                </div>
                <div>
                  <label className="text-xs text-gray-500 block mb-1">Rate (₹)</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="0"
                    value={item.rate || ''}
                    onChange={e => updateItem(item.id, 'rate', parseFloat(e.target.value) || 0)}
                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-orange-400"
                  />
                </div>
                <div>
                  <label className="text-xs text-gray-500 block mb-1">Amount</label>
                  <div className="border border-gray-100 rounded-lg px-3 py-2 text-sm font-semibold text-orange-600 bg-white">
                    {formatINR(item.qty * item.rate)}
                  </div>
                </div>
              </div>
            </div>
          ))}

          <button
            onClick={addItem}
            className="w-full border-2 border-dashed border-orange-200 text-orange-500 font-semibold rounded-xl py-3 text-sm hover:bg-orange-50 transition"
          >
            + Add Item
          </button>
        </div>

        {/* Payment Summary */}
        <div className="bg-white rounded-2xl p-5 shadow-sm space-y-3">
          <h2 className="font-bold text-gray-700 text-sm uppercase tracking-wide">💰 Payment</h2>

          <div className="flex items-center justify-between py-2 border-b border-gray-100">
            <span className="text-sm text-gray-600">Subtotal</span>
            <span className="font-bold text-gray-800">{formatINR(subtotal)}</span>
          </div>

          <div className="flex items-center gap-3">
            <label className="text-sm text-gray-600 whitespace-nowrap">Advance Paid</label>
            <div className="relative flex-1">
              <span className="absolute left-3 top-2.5 text-gray-400 text-sm">₹</span>
              <input
                type="number"
                min="0"
                placeholder="0"
                value={advance}
                onChange={e => setAdvance(e.target.value)}
                className="w-full border border-gray-200 rounded-xl pl-7 pr-3 py-2.5 text-sm outline-none focus:border-orange-400"
              />
            </div>
          </div>

          <div className={`flex items-center justify-between py-3 px-4 rounded-xl ${balance > 0 ? 'bg-red-50' : balance < 0 ? 'bg-green-50' : 'bg-gray-50'}`}>
            <span className="font-bold text-gray-700">Balance Due</span>
            <span className={`text-xl font-extrabold ${balance > 0 ? 'text-red-600' : balance < 0 ? 'text-green-600' : 'text-gray-500'}`}>
              {balance < 0 ? '−' : ''}{formatINR(Math.abs(balance))}
            </span>
          </div>
        </div>

        {/* Notes */}
        <div className="bg-white rounded-2xl p-5 shadow-sm">
          <h2 className="font-bold text-gray-700 text-sm uppercase tracking-wide mb-3">📝 Notes</h2>
          <textarea
            placeholder="Any special instructions, terms, or notes for the client…"
            value={notes}
            onChange={e => setNotes(e.target.value)}
            rows={3}
            className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm outline-none focus:border-orange-400 resize-none"
          />
        </div>

        {/* Action Buttons */}
        <div className="flex gap-3">
          <button
            onClick={() => setShowPreview(p => !p)}
            className="flex-1 border-2 border-orange-500 text-orange-600 font-bold py-3.5 rounded-xl hover:bg-orange-50 transition text-sm"
          >
            {showPreview ? '✕ Close Preview' : '👁 Preview Invoice'}
          </button>
          <button
            onClick={handlePrint}
            className="flex-1 bg-orange-500 hover:bg-orange-600 text-white font-bold py-3.5 rounded-xl transition text-sm shadow-md"
          >
            🖨️ Print / Save PDF
          </button>
        </div>
      </div>

      {/* ── INVOICE PREVIEW (also used for print) ── */}
      {showPreview && (
        <div className="max-w-2xl mx-auto px-4 mt-5 mb-10">
          <InvoicePrint
            invoiceNo={invoiceNo}
            invoiceDate={invoiceDate}
            clientName={clientName}
            clientPhone={clientPhone}
            clientEmail={clientEmail}
            eventDate={eventDate}
            eventTime={eventTime}
            eventVenue={eventVenue}
            eventCity={eventCity}
            items={items}
            subtotal={subtotal}
            advance={advanceNum}
            balance={balance}
            notes={notes}
          />
        </div>
      )}

      {/* ── PRINT-ONLY VERSION (always rendered, hidden on screen) ── */}
      <div className="print-only" ref={printRef}>
        <InvoicePrint
          invoiceNo={invoiceNo}
          invoiceDate={invoiceDate}
          clientName={clientName}
          clientPhone={clientPhone}
          clientEmail={clientEmail}
          eventDate={eventDate}
          eventTime={eventTime}
          eventVenue={eventVenue}
          eventCity={eventCity}
          items={items}
          subtotal={subtotal}
          advance={advanceNum}
          balance={balance}
          notes={notes}
        />
      </div>

      <style>{`
        @media print {
          body > * { display: none !important; }
          .print-only { display: block !important; }
          .print-only { position: fixed; top: 0; left: 0; width: 100%; z-index: 99999; background: white; }
        }
        .print-only { display: none; }
      `}</style>
    </div>
  );
}

type InvoicePrintProps = {
  invoiceNo: string;
  invoiceDate: string;
  clientName: string;
  clientPhone: string;
  clientEmail: string;
  eventDate: string;
  eventTime: string;
  eventVenue: string;
  eventCity: string;
  items: LineItem[];
  subtotal: number;
  advance: number;
  balance: number;
  notes: string;
};

function InvoicePrint({
  invoiceNo, invoiceDate,
  clientName, clientPhone, clientEmail,
  eventDate, eventTime, eventVenue, eventCity,
  items, subtotal, advance, balance, notes
}: InvoicePrintProps) {
  const fmtDate = (d: string) => {
    if (!d) return '—';
    const dt = new Date(d);
    return dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
  };
  const fmtTime = (t: string) => {
    if (!t) return '';
    const [h, m] = t.split(':').map(Number);
    const ampm = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 || 12;
    return `${h12}:${String(m).padStart(2, '0')} ${ampm}`;
  };

  return (
    <div className="bg-white rounded-2xl shadow-lg overflow-hidden border border-gray-100 print:shadow-none print:rounded-none print:border-none">
      {/* Header */}
      <div style={{ background: 'linear-gradient(135deg, #f97316, #ef4444)' }} className="px-8 py-6 text-white">
        <div className="flex items-start justify-between">
          <div>
            <div className="text-2xl font-extrabold tracking-tight">🎉 12th Hour Events</div>
            <div className="text-sm mt-1 text-orange-100">Premium Party Decoration Experts</div>
            <div className="text-xs mt-2 text-orange-200 space-y-0.5">
              <div>📞 +91 80735 52837</div>
              <div>📧 12thhourevents@gmail.com</div>
              <div>🌐 12thhourevents.in</div>
            </div>
          </div>
          <div className="text-right">
            <div className="text-xs text-orange-200 uppercase tracking-wider font-semibold">Invoice</div>
            <div className="text-xl font-extrabold mt-1">{invoiceNo || 'INV-XXXXXX'}</div>
            <div className="text-xs text-orange-200 mt-1">Date: {fmtDate(invoiceDate)}</div>
          </div>
        </div>
      </div>

      <div className="px-8 py-6 space-y-6">
        {/* Client + Event */}
        <div className="grid grid-cols-2 gap-6">
          <div>
            <div className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">Bill To</div>
            <div className="text-base font-bold text-gray-800">{clientName || '—'}</div>
            {clientPhone && <div className="text-sm text-gray-600 mt-0.5">📞 {clientPhone}</div>}
            {clientEmail && <div className="text-sm text-gray-600">📧 {clientEmail}</div>}
          </div>
          <div>
            <div className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">Event Details</div>
            {eventDate && (
              <div className="text-sm text-gray-700">
                📅 {fmtDate(eventDate)}{eventTime ? `, ${fmtTime(eventTime)}` : ''}
              </div>
            )}
            {eventCity && <div className="text-sm text-gray-700">📍 {eventCity}</div>}
            {eventVenue && <div className="text-sm text-gray-600 mt-0.5">{eventVenue}</div>}
          </div>
        </div>

        {/* Line Items Table */}
        <div>
          <table className="w-full text-sm">
            <thead>
              <tr style={{ background: '#fff7ed' }}>
                <th className="text-left py-2 px-3 text-xs font-bold text-orange-700 uppercase tracking-wider rounded-l-lg">#</th>
                <th className="text-left py-2 px-3 text-xs font-bold text-orange-700 uppercase tracking-wider">Description</th>
                <th className="text-center py-2 px-3 text-xs font-bold text-orange-700 uppercase tracking-wider">Qty</th>
                <th className="text-right py-2 px-3 text-xs font-bold text-orange-700 uppercase tracking-wider">Rate</th>
                <th className="text-right py-2 px-3 text-xs font-bold text-orange-700 uppercase tracking-wider rounded-r-lg">Amount</th>
              </tr>
            </thead>
            <tbody>
              {items.filter(i => i.description || i.rate).map((item, idx) => (
                <tr key={item.id} className="border-b border-gray-100">
                  <td className="py-2.5 px-3 text-gray-400 text-xs">{idx + 1}</td>
                  <td className="py-2.5 px-3 text-gray-700">{item.description || '—'}</td>
                  <td className="py-2.5 px-3 text-center text-gray-600">{item.qty}</td>
                  <td className="py-2.5 px-3 text-right text-gray-600">₹{item.rate.toLocaleString('en-IN')}</td>
                  <td className="py-2.5 px-3 text-right font-semibold text-gray-800">₹{(item.qty * item.rate).toLocaleString('en-IN')}</td>
                </tr>
              ))}
              {items.filter(i => i.description || i.rate).length === 0 && (
                <tr>
                  <td colSpan={5} className="py-4 text-center text-gray-400 text-sm">No items added yet</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Totals */}
        <div className="flex justify-end">
          <div className="w-64 space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-gray-500">Subtotal</span>
              <span className="font-semibold text-gray-700">₹{subtotal.toLocaleString('en-IN')}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-500">Advance Paid</span>
              <span className="font-semibold text-green-600">− ₹{advance.toLocaleString('en-IN')}</span>
            </div>
            <div className={`flex justify-between text-base font-extrabold rounded-xl py-2.5 px-3 ${balance > 0 ? 'bg-red-50 text-red-700' : balance < 0 ? 'bg-green-50 text-green-700' : 'bg-gray-50 text-gray-700'}`}>
              <span>Balance Due</span>
              <span>₹{Math.abs(balance).toLocaleString('en-IN')}{balance < 0 ? ' (Extra)' : ''}</span>
            </div>
          </div>
        </div>

        {/* Notes */}
        {notes && (
          <div className="bg-blue-50 rounded-xl p-4">
            <div className="text-xs font-bold text-blue-700 uppercase tracking-wider mb-1">Notes</div>
            <div className="text-sm text-blue-800 whitespace-pre-wrap">{notes}</div>
          </div>
        )}

        {/* Footer */}
        <div className="border-t border-gray-100 pt-4 text-center">
          <p className="text-xs text-gray-400">Thank you for choosing 12th Hour Events!</p>
          <p className="text-xs text-gray-300 mt-1">For support: WhatsApp +91 80735 52837 · 12thhourevents@gmail.com</p>
          <div className="mt-3 inline-flex items-center gap-1 bg-orange-50 text-orange-600 text-xs font-semibold px-3 py-1.5 rounded-full">
            <span>🎉</span>
            <span>12thhourevents.in</span>
          </div>
        </div>
      </div>
    </div>
  );
}
