'use client';
import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  type BizProfile, type DocForm, type DocType, type SavedDoc, type DocStatus,
  DEFAULT_BIZ, DEFAULT_SAC, STATES, emptyItem, makeId, seriesKey, formatNo, calcTotals,
  buildDocHtml, registerCsv, rupeesInWords,
} from '@/lib/invoiceDoc';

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

// ── Storage helpers (browser localStorage; keep a CSV backup via the register tab) ──
const LS_BIZ = 'he_biz_profile';
const LS_COUNTERS = 'he_doc_counters';
const LS_REGISTER = 'he_doc_register';

function load<T>(key: string, fallback: T): T {
  try { const raw = localStorage.getItem(key); return raw ? (JSON.parse(raw) as T) : fallback; } catch { return fallback; }
}
function store(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage blocked */ }
}

const today = () => new Date().toISOString().split('T')[0];
const addDays = (d: string, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x.toISOString().split('T')[0]; };
const inr = (n: number) => '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 });
const GSTIN_RE = /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/;

const blankForm = (type: DocType): DocForm => ({
  type, no: '', date: today(), validUntil: type === 'proforma' ? addDays(today(), 7) : '', refNo: '',
  clientName: '', clientPhone: '', clientEmail: '', clientGstin: '', clientAddress: '', placeOfSupply: '',
  eventDate: '', eventTime: '', eventVenue: '', eventCity: '',
  items: [emptyItem()], discount: 0, gstRate: 18, inclusive: false, sac: DEFAULT_SAC,
  advance: 0, notes: '', agentName: 'Satya',
});

const inputCls = 'w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm outline-none focus:border-orange-400 bg-white';
const labelCls = 'text-xs text-gray-500 font-semibold block mb-1';
const cardCls = 'bg-white rounded-2xl p-5 shadow-sm space-y-4';
const h2Cls = 'font-bold text-gray-700 text-sm uppercase tracking-wide';

export default function InvoiceClient() {
  const [pin, setPin] = useState('');
  const [authed, setAuthed] = useState(false);
  const [pinError, setPinError] = useState(false);

  const [tab, setTab] = useState<'create' | 'register'>('create');
  const [biz, setBiz] = useState<BizProfile>(DEFAULT_BIZ);
  const [showBiz, setShowBiz] = useState(false);
  const [docs, setDocs] = useState<SavedDoc[]>([]);
  const [form, setForm] = useState<DocForm>(() => blankForm('proforma'));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [filter, setFilter] = useState<'all' | DocType>('all');
  const [ready, setReady] = useState(false);

  const venueInputRef = useRef<HTMLInputElement>(null);
  const handlePlaceSelect = useCallback((address: string) => setForm(f => ({ ...f, eventVenue: address })), []);
  const mapsLoaded = usePlacesAutocomplete(venueInputRef, handlePlaceSelect);

  // Load saved data once in the browser
  useEffect(() => {
    setBiz({ ...DEFAULT_BIZ, ...load<Partial<BizProfile>>(LS_BIZ, {}) });
    setDocs(load<SavedDoc[]>(LS_REGISTER, []));
    setReady(true);
  }, []);

  const nextNo = useCallback((type: DocType, date: string) => {
    const key = seriesKey(type, date);
    const counters = load<Record<string, number>>(LS_COUNTERS, {});
    return formatNo(key, (counters[key] || 0) + 1);
  }, []);

  // New (unsaved) document: keep the number in step with type / financial year
  const fy = seriesKey(form.type, form.date);
  useEffect(() => {
    if (!ready || editingId) return;
    setForm(f => ({ ...f, no: nextNo(f.type, f.date) }));
  }, [ready, editingId, fy, nextNo, docs.length]);

  const set = <K extends keyof DocForm>(k: K, v: DocForm[K]) => setForm(f => ({ ...f, [k]: v }));
  const totals = useMemo(() => calcTotals(form, biz.state), [form, biz.state]);
  const html = useMemo(() => buildDocHtml(form, biz), [form, biz]);

  const updateItem = (id: string, field: 'description' | 'qty' | 'rate', value: string | number) =>
    setForm(f => ({ ...f, items: f.items.map(i => (i.id === id ? { ...i, [field]: value } : i)) }));

  const saveBiz = (b: BizProfile) => { setBiz(b); store(LS_BIZ, b); };
  const persistDocs = (next: SavedDoc[]) => { setDocs(next); store(LS_REGISTER, next); };

  const isTax = form.type === 'tax';
  const gstinOk = !form.clientGstin || GSTIN_RE.test(form.clientGstin.trim().toUpperCase());
  const missingBizGstin = isTax && !biz.gstin.trim();

  const switchType = (type: DocType) => {
    if (editingId) return; // a saved document keeps its type
    setForm(f => ({ ...f, type, validUntil: type === 'proforma' ? addDays(f.date, 7) : '' }));
  };

  const newDoc = () => { setEditingId(null); setForm({ ...blankForm('proforma'), no: nextNo('proforma', today()) }); setMsg(null); setShowPreview(false); setTab('create'); };

  const handleSave = () => {
    setMsg(null);
    if (!form.clientName.trim()) return setMsg({ ok: false, text: 'Enter the client name first.' });
    if (!form.items.some(i => i.description.trim() && Number(i.rate) > 0)) return setMsg({ ok: false, text: 'Add at least one item with a rate.' });
    if (missingBizGstin) return setMsg({ ok: false, text: 'Add your GSTIN under Business details before issuing a tax invoice.' });
    if (!form.no.trim()) return setMsg({ ok: false, text: 'Document number is empty.' });
    const clash = docs.find(d => d.form.type === form.type && d.form.no.trim() === form.no.trim() && d.id !== editingId);
    if (clash) return setMsg({ ok: false, text: `${form.no} is already used. Change the number.` });

    let next: SavedDoc[];
    if (editingId) {
      next = docs.map(d => (d.id === editingId ? { ...d, form, total: totals.total } : d));
    } else {
      const entry: SavedDoc = { id: makeId() + Date.now().toString(36), status: 'issued', createdAt: Date.now(), form, total: totals.total };
      next = [entry, ...docs];
      setEditingId(entry.id);
      // advance the series counter
      const key = seriesKey(form.type, form.date);
      if (form.no.startsWith(key + '/')) {
        const n = parseInt(form.no.slice(key.length + 1), 10);
        if (!isNaN(n)) {
          const counters = load<Record<string, number>>(LS_COUNTERS, {});
          counters[key] = Math.max(counters[key] || 0, n);
          store(LS_COUNTERS, counters);
        }
      }
      // tax invoice raised against a proforma: mark the proforma as converted
      if (form.type === 'tax' && form.refNo) {
        next = next.map(d => (d.form.type === 'proforma' && d.form.no === form.refNo ? { ...d, status: 'converted' as DocStatus } : d));
      }
    }
    persistDocs(next);
    setMsg({ ok: true, text: `Saved ${form.no}. Find it in the Register tab.` });
  };

  const handlePrint = () => {
    if (missingBizGstin) return setMsg({ ok: false, text: 'Add your GSTIN under Business details before issuing a tax invoice.' });
    const win = window.open('', '_blank');
    if (win) { win.document.write(buildDocHtml(form, biz, { autoPrint: true })); win.document.close(); }
  };

  const openDoc = (d: SavedDoc) => { setForm(d.form); setEditingId(d.id); setTab('create'); setMsg(null); setShowPreview(false); };
  const convert = (d: SavedDoc) => {
    const t = today();
    setEditingId(null);
    setForm({ ...d.form, type: 'tax', date: t, validUntil: '', refNo: d.form.no, no: nextNo('tax', t) });
    setTab('create'); setShowPreview(false);
    setMsg({ ok: true, text: `Tax invoice drafted from ${d.form.no}. Check it and press Save.` });
  };
  const setStatus = (id: string, status: DocStatus) => persistDocs(docs.map(d => (d.id === id ? { ...d, status } : d)));
  const removeDoc = (d: SavedDoc) => {
    if (!window.confirm(`Delete ${d.form.no}? This cannot be undone. (For a tax invoice, use Cancel instead so the number stays on record.)`)) return;
    persistDocs(docs.filter(x => x.id !== d.id));
    if (editingId === d.id) newDoc();
  };

  const downloadCsv = () => {
    const blob = new Blob([registerCsv(docs, biz.state)], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `12HE-invoice-register-${today()}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  // ── PIN screen ─────────────────────────────────────────────────
  if (!authed) return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-lg p-8 w-full max-w-sm text-center">
        <div className="text-4xl mb-3">🔐</div>
        <h1 className="text-xl font-bold text-gray-800 mb-1">Invoices</h1>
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

  const shown = docs.filter(d => filter === 'all' || d.form.type === filter);
  const statusCls: Record<DocStatus, string> = {
    issued: 'bg-blue-50 text-blue-700', paid: 'bg-green-50 text-green-700',
    converted: 'bg-purple-50 text-purple-700', cancelled: 'bg-gray-100 text-gray-500 line-through',
  };

  return (
    <div className="min-h-screen bg-gray-50 pb-24">
      {/* Header */}
      <div className="bg-white border-b border-gray-200 sticky top-0 z-10 px-4 py-3 flex items-center justify-between">
        <div>
          <h1 className="font-bold text-gray-800">🧾 Proforma &amp; Tax Invoices</h1>
          <p className="text-xs text-gray-400">12th Hour Events</p>
        </div>
        <div className="flex gap-2">
          <a href="/admin/quotation" className="text-xs font-bold px-3 py-2 rounded-xl bg-purple-50 text-purple-700 border border-purple-200">💬 Quote</a>
          <a href="/admin/gallery" className="text-xs font-bold px-3 py-2 rounded-xl bg-pink-50 text-pink-700 border border-pink-200">🖼 Gallery</a>
          <a href="/admin/leads" className="text-xs font-bold px-3 py-2 rounded-xl bg-blue-50 text-blue-600 border border-blue-200">📊 CRM</a>
          <a href="/admin" className="text-xs font-bold px-3 py-2 rounded-xl bg-gray-100 text-gray-600 border border-gray-200">⚙️ Admin</a>
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 pt-4">
        <div className="flex gap-2 bg-gray-200/70 p-1 rounded-xl">
          {(['create', 'register'] as const).map(t => (
            <button key={t} onClick={() => setTab(t)}
              className={`flex-1 py-2 rounded-lg text-sm font-bold transition ${tab === t ? 'bg-white text-orange-600 shadow-sm' : 'text-gray-500'}`}>
              {t === 'create' ? '✏️ Create' : `📚 Register (${docs.length})`}
            </button>
          ))}
        </div>
      </div>

      {/* ───────────── REGISTER ───────────── */}
      {tab === 'register' && (
        <div className="max-w-2xl mx-auto px-4 py-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex gap-1.5">
              {([['all', 'All'], ['proforma', 'Proforma'], ['tax', 'Tax']] as const).map(([k, l]) => (
                <button key={k} onClick={() => setFilter(k)}
                  className={`text-xs font-bold px-3 py-1.5 rounded-full border ${filter === k ? 'bg-orange-500 text-white border-orange-500' : 'bg-white text-gray-600 border-gray-200'}`}>{l}</button>
              ))}
            </div>
            <button onClick={downloadCsv} disabled={!docs.length}
              className="text-xs font-bold px-3 py-2 rounded-xl bg-green-50 text-green-700 border border-green-200 disabled:opacity-40">⬇ CSV for CA</button>
          </div>
          <p className="text-[11px] text-gray-400">Saved in this browser only. Download the CSV regularly as your backup and for GST filing.</p>

          {shown.length === 0 && <div className="bg-white rounded-2xl p-8 text-center text-sm text-gray-400">Nothing here yet. Create a proforma or tax invoice and press Save.</div>}

          {shown.map(d => {
            const f = d.form;
            return (
              <div key={d.id} className="bg-white rounded-2xl p-4 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${f.type === 'tax' ? 'bg-orange-100 text-orange-700' : 'bg-amber-50 text-amber-700'}`}>
                        {f.type === 'tax' ? 'TAX INVOICE' : 'PROFORMA'}
                      </span>
                      <span className="font-bold text-gray-800 text-sm">{f.no}</span>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${statusCls[d.status]}`}>{d.status}</span>
                    </div>
                    <div className="text-sm text-gray-700 mt-1 truncate">{f.clientName}</div>
                    <div className="text-xs text-gray-400">{f.date}{f.refNo ? ` · against ${f.refNo}` : ''}{f.eventCity ? ` · ${f.eventCity}` : ''}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-extrabold text-gray-800">{inr(d.total)}</div>
                    {Number(f.advance) > 0 && <div className="text-[11px] text-green-600">adv {inr(Number(f.advance))}</div>}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 mt-3">
                  <button onClick={() => openDoc(d)} className="text-xs font-bold px-3 py-1.5 rounded-lg bg-gray-100 text-gray-700">Open / Print</button>
                  {f.type === 'proforma' && d.status === 'issued' && (
                    <button onClick={() => convert(d)} className="text-xs font-bold px-3 py-1.5 rounded-lg bg-orange-500 text-white">→ Make Tax Invoice</button>
                  )}
                  {d.status === 'issued' && f.type === 'tax' && (
                    <button onClick={() => setStatus(d.id, 'paid')} className="text-xs font-bold px-3 py-1.5 rounded-lg bg-green-50 text-green-700">Mark paid</button>
                  )}
                  {d.status !== 'cancelled' && d.status !== 'converted' && (
                    <button onClick={() => setStatus(d.id, 'cancelled')} className="text-xs font-bold px-3 py-1.5 rounded-lg bg-gray-50 text-gray-500">Cancel</button>
                  )}
                  <button onClick={() => removeDoc(d)} className="text-xs font-bold px-3 py-1.5 rounded-lg bg-red-50 text-red-500">Delete</button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ───────────── CREATE ───────────── */}
      {tab === 'create' && (
        <div className="max-w-2xl mx-auto px-4 py-5 space-y-5">

          {/* Document type */}
          <div className={cardCls}>
            <div className="grid grid-cols-2 gap-2">
              {([['proforma', '📄 Proforma Invoice', 'Before booking, to take advance'], ['tax', '🧾 Tax Invoice', 'GST invoice for payment received']] as const).map(([t, title, sub]) => (
                <button key={t} onClick={() => switchType(t)} disabled={!!editingId && form.type !== t}
                  className={`text-left rounded-xl border-2 px-3 py-3 transition ${form.type === t ? 'border-orange-500 bg-orange-50' : 'border-gray-200 bg-white'} ${editingId && form.type !== t ? 'opacity-40' : ''}`}>
                  <div className="font-bold text-sm text-gray-800">{title}</div>
                  <div className="text-[11px] text-gray-500">{sub}</div>
                </button>
              ))}
            </div>
            {editingId && <div className="flex items-center justify-between text-xs text-gray-500"><span>Editing saved document</span><button onClick={newDoc} className="font-bold text-orange-600">+ New</button></div>}
            {form.refNo && <div className="text-xs text-purple-700 bg-purple-50 rounded-lg px-3 py-2">Raised against proforma <b>{form.refNo}</b></div>}
            {missingBizGstin && (
              <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                A tax invoice needs your GSTIN. Open <b>Business details</b> below and add it. If you are not GST-registered yet, use a proforma only.
              </div>
            )}
          </div>

          {/* Business details */}
          <div className={cardCls}>
            <button onClick={() => setShowBiz(s => !s)} className="w-full flex items-center justify-between">
              <h2 className={h2Cls}>🏢 Business details (appear on invoices)</h2>
              <span className="text-gray-400 text-sm">{showBiz ? '▲' : '▼'}</span>
            </button>
            {!showBiz && <p className="text-xs text-gray-500 -mt-2">{biz.legalName} · {biz.state} · GSTIN: {biz.gstin || <span className="text-amber-600 font-semibold">not set</span>}</p>}
            {showBiz && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div><label className={labelCls}>Legal / trade name</label><input className={inputCls} value={biz.legalName} onChange={e => saveBiz({ ...biz, legalName: e.target.value })} /></div>
                  <div><label className={labelCls}>State (for CGST+SGST vs IGST)</label>
                    <select className={inputCls} value={biz.state} onChange={e => saveBiz({ ...biz, state: e.target.value })}>{STATES.map(s => <option key={s}>{s}</option>)}</select></div>
                  <div><label className={labelCls}>GSTIN</label><input className={inputCls + ' uppercase'} value={biz.gstin} maxLength={15} onChange={e => saveBiz({ ...biz, gstin: e.target.value.toUpperCase() })} /></div>
                  <div><label className={labelCls}>PAN</label><input className={inputCls + ' uppercase'} value={biz.pan} maxLength={10} onChange={e => saveBiz({ ...biz, pan: e.target.value.toUpperCase() })} /></div>
                  <div><label className={labelCls}>Phone</label><input className={inputCls} value={biz.phone} onChange={e => saveBiz({ ...biz, phone: e.target.value })} /></div>
                  <div><label className={labelCls}>Email</label><input className={inputCls} value={biz.email} onChange={e => saveBiz({ ...biz, email: e.target.value })} /></div>
                </div>
                <div><label className={labelCls}>Registered address</label><textarea rows={2} className={inputCls + ' resize-none'} value={biz.address} onChange={e => saveBiz({ ...biz, address: e.target.value })} /></div>
                <div><label className={labelCls}>Bank / UPI details (printed on invoice)</label><textarea rows={3} className={inputCls + ' resize-none'} placeholder={'A/c name:\nA/c no:\nIFSC:\nUPI:'} value={biz.bank} onChange={e => saveBiz({ ...biz, bank: e.target.value })} /></div>
                {biz.gstin && !GSTIN_RE.test(biz.gstin) && <p className="text-xs text-red-500">GSTIN format looks wrong (15 characters).</p>}
              </div>
            )}
          </div>

          {/* Document meta */}
          <div className={cardCls}>
            <h2 className={h2Cls}>📋 {isTax ? 'Tax invoice' : 'Proforma'} details</h2>
            <div className="grid grid-cols-2 gap-3">
              <div><label className={labelCls}>{isTax ? 'Invoice' : 'Proforma'} No.</label><input className={inputCls} value={form.no} onChange={e => set('no', e.target.value)} /></div>
              <div><label className={labelCls}>Date</label><input type="date" className={inputCls} value={form.date} onChange={e => set('date', e.target.value)} /></div>
              {!isTax && <div><label className={labelCls}>Valid until</label><input type="date" className={inputCls} value={form.validUntil} onChange={e => set('validUntil', e.target.value)} /></div>}
              <div><label className={labelCls}>Booked by</label>
                <select className={inputCls} value={form.agentName} onChange={e => set('agentName', e.target.value)}><option>Satya</option><option>Mahesh</option><option>Chaitanya</option></select></div>
            </div>
          </div>

          {/* Client */}
          <div className={cardCls}>
            <h2 className={h2Cls}>👤 Client</h2>
            <div><label className={labelCls}>Client / company name *</label><input className={inputCls} value={form.clientName} onChange={e => set('clientName', e.target.value)} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className={labelCls}>Phone</label><input type="tel" className={inputCls} value={form.clientPhone} onChange={e => set('clientPhone', e.target.value)} /></div>
              <div><label className={labelCls}>Email</label><input type="email" className={inputCls} value={form.clientEmail} onChange={e => set('clientEmail', e.target.value)} /></div>
              <div><label className={labelCls}>Client GSTIN (companies only)</label>
                <input className={inputCls + ' uppercase'} maxLength={15} value={form.clientGstin} onChange={e => set('clientGstin', e.target.value.toUpperCase())} />
                {!gstinOk && <p className="text-[11px] text-red-500 mt-1">GSTIN format looks wrong.</p>}</div>
              <div><label className={labelCls}>Place of supply (state)</label>
                <select className={inputCls} value={form.placeOfSupply} onChange={e => set('placeOfSupply', e.target.value)}>
                  <option value="">{biz.state} (same as ours)</option>{STATES.filter(s => s !== biz.state).map(s => <option key={s}>{s}</option>)}</select></div>
            </div>
            <div><label className={labelCls}>Billing address</label><textarea rows={2} className={inputCls + ' resize-none'} value={form.clientAddress} onChange={e => set('clientAddress', e.target.value)} /></div>
            <p className="text-[11px] text-gray-400 -mt-1">Place of supply for event services is normally where the event happens (location of the venue) for B2C, or the client&apos;s registered state for B2B. Check with your CA if unsure.</p>
          </div>

          {/* Event */}
          <div className={cardCls}>
            <h2 className={h2Cls}>🎉 Event</h2>
            <div className="grid grid-cols-2 gap-3">
              <div><label className={labelCls}>Event date</label><input type="date" className={inputCls} value={form.eventDate} onChange={e => set('eventDate', e.target.value)} /></div>
              <div><label className={labelCls}>Time</label><input type="time" className={inputCls} value={form.eventTime} onChange={e => set('eventTime', e.target.value)} /></div>
            </div>
            <div><label className={labelCls}>City</label><input className={inputCls} value={form.eventCity} onChange={e => set('eventCity', e.target.value)} /></div>
            <div><label className={labelCls}>Venue {mapsLoaded && <span className="text-green-500 font-normal">· Google search on</span>}</label>
              <input ref={venueInputRef} className={inputCls} value={form.eventVenue} onChange={e => set('eventVenue', e.target.value)} /></div>
          </div>

          {/* Items */}
          <div className={cardCls}>
            <h2 className={h2Cls}>📦 Services / items</h2>
            <datalist id="svc-list">{SERVICE_ITEMS.map(s => <option key={s} value={s} />)}</datalist>
            {form.items.map((item, idx) => (
              <div key={item.id} className="rounded-xl border border-gray-100 p-3 space-y-2 bg-gray-50/60">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-gray-400">ITEM {idx + 1}</span>
                  {form.items.length > 1 && <button onClick={() => set('items', form.items.filter(i => i.id !== item.id))} className="text-xs text-red-500 font-bold">Remove</button>}
                </div>
                <input list="svc-list" placeholder="Description" className={inputCls} value={item.description} onChange={e => updateItem(item.id, 'description', e.target.value)} />
                <div className="grid grid-cols-3 gap-2">
                  <div><label className="text-[11px] text-gray-500 block mb-1">Qty</label>
                    <input type="number" min={1} className={inputCls} value={item.qty} onChange={e => updateItem(item.id, 'qty', Math.max(1, parseInt(e.target.value) || 1))} /></div>
                  <div><label className="text-[11px] text-gray-500 block mb-1">Rate (₹)</label>
                    <input type="number" min={0} className={inputCls} value={item.rate || ''} onChange={e => updateItem(item.id, 'rate', parseFloat(e.target.value) || 0)} /></div>
                  <div><label className="text-[11px] text-gray-500 block mb-1">Amount</label>
                    <div className="px-3 py-2.5 text-sm font-bold text-gray-700">{inr(item.qty * item.rate)}</div></div>
                </div>
              </div>
            ))}
            <button onClick={() => set('items', [...form.items, emptyItem()])} className="w-full border-2 border-dashed border-orange-300 text-orange-600 font-bold text-sm py-2.5 rounded-xl">+ Add item</button>
          </div>

          {/* GST & payment */}
          <div className={cardCls}>
            <h2 className={h2Cls}>💰 GST &amp; payment</h2>
            <div className="grid grid-cols-2 gap-3">
              <div><label className={labelCls}>GST rate</label>
                <select className={inputCls} value={form.gstRate} onChange={e => set('gstRate', parseFloat(e.target.value))}>
                  {[18, 12, 5, 0].map(r => <option key={r} value={r}>{r === 0 ? '0% (no GST)' : r + '%'}</option>)}</select></div>
              <div><label className={labelCls}>SAC code</label><input className={inputCls} value={form.sac} onChange={e => set('sac', e.target.value)} /></div>
              <div><label className={labelCls}>Discount (₹, before tax)</label>
                <input type="number" min={0} className={inputCls} value={form.discount || ''} onChange={e => set('discount', parseFloat(e.target.value) || 0)} /></div>
              <div><label className={labelCls}>{isTax ? 'Advance already received (₹)' : 'Advance to collect (₹)'}</label>
                <input type="number" min={0} className={inputCls} value={form.advance || ''} onChange={e => set('advance', parseFloat(e.target.value) || 0)} /></div>
            </div>
            <label className="flex items-center gap-2 text-sm text-gray-600">
              <input type="checkbox" checked={form.inclusive} onChange={e => set('inclusive', e.target.checked)} className="w-4 h-4 accent-orange-500" />
              Rates I entered already include GST
            </label>
            <div className="rounded-xl bg-orange-50/70 border border-orange-100 p-4 text-sm space-y-1.5">
              {Number(form.discount) > 0 && <Row l="Discount" v={'− ' + inr(Number(form.discount))} />}
              <Row l="Taxable value" v={inr(totals.taxable)} />
              {form.gstRate > 0 && (totals.intra
                ? <><Row l={`CGST @ ${form.gstRate / 2}%`} v={inr(totals.cgst)} /><Row l={`SGST @ ${form.gstRate / 2}%`} v={inr(totals.sgst)} /></>
                : <Row l={`IGST @ ${form.gstRate}%`} v={inr(totals.igst)} />)}
              {totals.roundOff !== 0 && <Row l="Round off" v={(totals.roundOff > 0 ? '+ ' : '− ') + inr(Math.abs(totals.roundOff))} />}
              <div className="flex justify-between font-extrabold text-gray-900 border-t border-orange-200 pt-2"><span>Total</span><span>{inr(totals.total)}</span></div>
              {Number(form.advance) > 0 && <div className="flex justify-between font-bold text-red-600"><span>Balance due</span><span>{inr(Math.max(0, totals.balance))}</span></div>}
              <div className="text-[11px] text-gray-500 pt-1">{rupeesInWords(totals.total)}</div>
              <div className="text-[11px] text-gray-400">{totals.intra ? `Same state (${biz.state}): CGST + SGST` : `Other state (${form.placeOfSupply}): IGST`}</div>
            </div>
          </div>

          {/* Notes */}
          <div className={cardCls}>
            <h2 className={h2Cls}>📝 Extra notes (printed above the standard terms)</h2>
            <textarea rows={3} className={inputCls + ' resize-none'} value={form.notes} onChange={e => set('notes', e.target.value)} />
          </div>

          {msg && <div className={`text-sm rounded-xl px-4 py-3 ${msg.ok ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-600'}`}>{msg.text}</div>}

          <div className="grid grid-cols-3 gap-2">
            <button onClick={() => setShowPreview(p => !p)} className="border-2 border-orange-500 text-orange-600 font-bold py-3.5 rounded-xl text-sm">{showPreview ? '✕ Close' : '👁 Preview'}</button>
            <button onClick={handlePrint} className="bg-gray-800 text-white font-bold py-3.5 rounded-xl text-sm">🖨️ PDF / Print</button>
            <button onClick={handleSave} className="bg-orange-500 hover:bg-orange-600 text-white font-bold py-3.5 rounded-xl text-sm shadow-md">💾 Save</button>
          </div>
          <p className="text-[11px] text-gray-400 text-center">Save adds it to the Register and uses up the number. Print alone does not.</p>

          {showPreview && (
            <iframe title="Preview" srcDoc={html} className="w-full bg-white rounded-2xl shadow-sm border border-gray-200" style={{ height: 1000 }} />
          )}
        </div>
      )}
    </div>
  );
}

function Row({ l, v }: { l: string; v: string }) {
  return <div className="flex justify-between text-gray-600"><span>{l}</span><span className="font-semibold text-gray-800">{v}</span></div>;
}
