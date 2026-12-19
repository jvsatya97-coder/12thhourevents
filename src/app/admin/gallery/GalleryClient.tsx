'use client';
import { useState, useEffect, useMemo, useRef, useCallback } from 'react';

const ADMIN_PIN = '12he2024';

type Photo = {
  id: string; file: string; url: string; thumb: string; eventId: string; title: string;
  occasion: string; theme: string; city: string; eventDate: string; price: string; notes: string; createdAt: number;
};
type EventGroup = { eventId: string; photos: Photo[]; cover: Photo; sort: number };

const OCCASIONS = ['Birthday', 'Anniversary', 'Baby Shower', 'Welcome Baby', 'Bachelorette', 'Kids Activities', 'Corporate', 'Other'];
const THEMES = ['Dinosaur', 'Cricket', 'Disney Princess', 'Unicorn', 'Jungle', 'Space', 'Superhero', 'Cocomelon', 'Barbie', 'Mermaid', 'Football', 'Rose Setup', 'Balloon Arch', 'Ring Decor', 'Wall Decor'];
const CITIES = ['Delhi', 'Bangalore', 'Mumbai', 'Hyderabad', 'Kolkata', 'Pune', 'Chennai', 'Ahmedabad', 'Lucknow', 'Gurgaon', 'Noida', 'Ghaziabad', 'Faridabad', 'Thane'];

const inputCls = 'w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm outline-none focus:border-orange-400 bg-white';
const labelCls = 'text-xs text-gray-500 font-semibold block mb-1';

const fmtDate = (d: string) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

// Resize on the phone before uploading: a 4000px camera photo becomes ~300 KB, the thumbnail ~25 KB
async function shrink(file: File, maxSide: number, quality: number): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas not supported');
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close?.();
  return await new Promise((res, rej) => canvas.toBlob(b => (b ? res(b) : rej(new Error('Could not compress'))), 'image/jpeg', quality));
}

export default function GalleryClient() {
  const [pin, setPin] = useState('');
  const [authed, setAuthed] = useState(false);
  const [pinError, setPinError] = useState(false);
  const [tab, setTab] = useState<'browse' | 'add'>('browse');

  const [photos, setPhotos] = useState<Photo[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [q, setQ] = useState('');
  const [fOcc, setFOcc] = useState('');
  const [fCity, setFCity] = useState('');
  const [openEvent, setOpenEvent] = useState<string | null>(null);

  const api = useCallback(async (method: string, path = '', body?: BodyInit, json = false) => {
    const res = await fetch('/api/gallery' + path, {
      method, body, cache: 'no-store',
      headers: { 'x-admin-pin': ADMIN_PIN, ...(json ? { 'Content-Type': 'application/json' } : {}) },
    });
    const data = await res.json().catch(() => ({ ok: false, error: `Server error ${res.status}` }));
    if (!data.ok) throw new Error(data.error || 'Failed');
    return data;
  }, []);

  const load = useCallback(async () => {
    setLoading(true); setLoadError('');
    try { setPhotos((await api('GET')).photos as Photo[]); }
    catch (e) { setLoadError(e instanceof Error ? e.message : 'Could not load'); }
    setLoading(false);
  }, [api]);

  useEffect(() => { if (authed) load(); }, [authed, load]);

  const events = useMemo<EventGroup[]>(() => {
    const map = new Map<string, Photo[]>();
    photos.forEach(p => map.set(p.eventId, [...(map.get(p.eventId) || []), p]));
    return [...map.entries()].map(([eventId, ps]) => {
      const sorted = [...ps].sort((a, b) => a.createdAt - b.createdAt);
      return { eventId, photos: sorted, cover: sorted[0], sort: sorted[0].eventDate ? new Date(sorted[0].eventDate).getTime() : sorted[0].createdAt };
    }).sort((a, b) => b.sort - a.sort);
  }, [photos]);

  const shown = useMemo(() => {
    const toks = q.toLowerCase().split(/\s+/).filter(Boolean);
    return events.filter(e => {
      const c = e.cover;
      if (fOcc && c.occasion !== fOcc) return false;
      if (fCity && c.city !== fCity) return false;
      const hay = `${c.title} ${c.occasion} ${c.theme} ${c.city} ${c.notes} ${c.price}`.toLowerCase();
      return toks.every(t => hay.includes(t));
    });
  }, [events, q, fOcc, fCity]);

  const cityList = useMemo(() => [...new Set(photos.map(p => p.city).filter(Boolean))].sort(), [photos]);
  const themeList = useMemo(() => [...new Set([...THEMES, ...photos.map(p => p.theme).filter(Boolean)])], [photos]);
  const active = openEvent ? events.find(e => e.eventId === openEvent) || null : null;

  // ── PIN screen ──
  if (!authed) return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-lg p-8 w-full max-w-sm text-center">
        <div className="text-4xl mb-3">🖼️</div>
        <h1 className="text-xl font-bold text-gray-800 mb-1">Work Gallery</h1>
        <p className="text-sm text-gray-500 mb-6">12th Hour Events</p>
        <input type="password" placeholder="Enter PIN" value={pin}
          onChange={e => { setPin(e.target.value); setPinError(false); }}
          onKeyDown={e => { if (e.key === 'Enter') { if (pin === ADMIN_PIN) setAuthed(true); else setPinError(true); } }}
          className="w-full border border-gray-300 rounded-xl px-4 py-3 text-center text-lg tracking-widest outline-none focus:border-orange-400 mb-3" />
        {pinError && <p className="text-red-500 text-sm mb-3">Wrong PIN</p>}
        <button onClick={() => { if (pin === ADMIN_PIN) setAuthed(true); else setPinError(true); }}
          className="w-full bg-orange-500 hover:bg-orange-600 text-white font-bold py-3 rounded-xl transition">Enter</button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-gray-50 pb-24">
      <div className="bg-white border-b border-gray-200 sticky top-0 z-10 px-4 py-3 flex items-center justify-between">
        <div>
          <h1 className="font-bold text-gray-800">🖼️ Work Gallery</h1>
          <p className="text-xs text-gray-400">{events.length} events · {photos.length} photos</p>
        </div>
        <div className="flex gap-2">
          <a href="/admin/leads" className="text-xs font-bold px-3 py-2 rounded-xl bg-blue-50 text-blue-600 border border-blue-200">📊 CRM</a>
          <a href="/admin" className="text-xs font-bold px-3 py-2 rounded-xl bg-gray-100 text-gray-600 border border-gray-200">⚙️ Admin</a>
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-4 pt-4">
        <div className="flex gap-2 bg-gray-200/70 p-1 rounded-xl">
          {(['browse', 'add'] as const).map(t => (
            <button key={t} onClick={() => setTab(t)}
              className={`flex-1 py-2 rounded-lg text-sm font-bold transition ${tab === t ? 'bg-white text-orange-600 shadow-sm' : 'text-gray-500'}`}>
              {t === 'browse' ? '🔎 Find photos' : '➕ Add photos'}
            </button>
          ))}
        </div>
      </div>

      {tab === 'browse' && (
        <div className="max-w-3xl mx-auto px-4 py-4 space-y-3">
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search: dinosaur, delhi, anniversary, rose…" className={inputCls + ' text-base py-3'} />
          <div className="grid grid-cols-2 gap-2">
            <select className={inputCls} value={fOcc} onChange={e => setFOcc(e.target.value)}>
              <option value="">All occasions</option>{OCCASIONS.map(o => <option key={o}>{o}</option>)}</select>
            <select className={inputCls} value={fCity} onChange={e => setFCity(e.target.value)}>
              <option value="">All cities</option>{cityList.map(c => <option key={c}>{c}</option>)}</select>
          </div>

          {loadError && (
            <div className="bg-red-50 text-red-600 text-sm rounded-xl px-4 py-3">
              {loadError} <button onClick={load} className="font-bold underline ml-1">Retry</button>
            </div>
          )}
          {loading && photos.length === 0 && <div className="text-center text-sm text-gray-400 py-10">Loading…</div>}
          {!loading && !loadError && events.length === 0 && (
            <div className="bg-white rounded-2xl p-8 text-center text-sm text-gray-400">No photos yet. Open <b>Add photos</b> and upload your first event.</div>
          )}
          {!loading && events.length > 0 && shown.length === 0 && <div className="text-center text-sm text-gray-400 py-10">Nothing matches. Try fewer words.</div>}

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {shown.map(e => (
              <button key={e.eventId} onClick={() => setOpenEvent(e.eventId)} className="bg-white rounded-2xl overflow-hidden shadow-sm text-left active:scale-[.98] transition">
                <div className="relative aspect-square bg-gray-100">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={e.cover.thumb} alt={e.cover.title} loading="lazy" decoding="async" className="w-full h-full object-cover" />
                  {e.photos.length > 1 && <span className="absolute top-2 right-2 bg-black/60 text-white text-[10px] font-bold px-2 py-0.5 rounded-full">{e.photos.length} photos</span>}
                </div>
                <div className="p-2.5">
                  <div className="text-sm font-bold text-gray-800 leading-tight line-clamp-2">{e.cover.title || `${e.cover.theme} ${e.cover.occasion}`}</div>
                  <div className="text-[11px] text-gray-500 mt-0.5">{[e.cover.city, e.cover.price && `₹${e.cover.price}`].filter(Boolean).join(' · ')}</div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {tab === 'add' && <AddPhotos themes={themeList} api={api} onDone={async () => { await load(); setTab('browse'); }} />}

      {active && (
        <Viewer
          key={active.eventId}
          ev={active}
          themes={themeList}
          onClose={() => setOpenEvent(null)}
          onChanged={(ph) => setPhotos(ph)}
          api={api}
        />
      )}
    </div>
  );
}

type Api = (method: string, path?: string, body?: BodyInit, json?: boolean) => Promise<{ photos?: Photo[]; photo?: Photo }>;

// ───────────────────────────── Add photos ─────────────────────────────
function AddPhotos({ themes, api, onDone }: { themes: string[]; api: Api; onDone: () => void }) {
  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [occasion, setOccasion] = useState('Birthday');
  const [theme, setTheme] = useState('');
  const [city, setCity] = useState('');
  const [eventDate, setEventDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [price, setPrice] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const urls = files.map(f => URL.createObjectURL(f));
    setPreviews(urls);
    return () => urls.forEach(u => URL.revokeObjectURL(u));
  }, [files]);

  const upload = async () => {
    setError('');
    if (!files.length) return setError('Choose at least one photo.');
    if (!theme.trim() && !occasion) return setError('Add the occasion or theme.');
    setBusy(true); setProgress(0);
    const eventId = Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    const title = `${theme.trim() ? theme.trim() + ' ' : ''}${occasion} Decoration${city ? ' in ' + city : ''}`;
    let done = 0;
    try {
      for (let i = 0; i < files.length; i++) {
        const [full, thumb] = await Promise.all([shrink(files[i], 1600, 0.85), shrink(files[i], 480, 0.75)]);
        const fd = new FormData();
        fd.append('file', full, 'photo.jpg');
        fd.append('thumb', thumb, 'thumb.jpg');
        fd.append('meta', JSON.stringify({ eventId, title, occasion, theme: theme.trim(), city: city.trim(), eventDate, price: price.replace(/[^\d]/g, ''), notes }));
        await api('POST', '', fd);
        done = i + 1;
        setProgress(done);
      }
      setFiles([]); setNotes('');
      onDone();
    } catch (e) {
      setError(`${e instanceof Error ? e.message : 'Upload failed'}. ${done} of ${files.length} photos were saved. Open Find photos to check before retrying.`);
    }
    setBusy(false);
  };

  return (
    <div className="max-w-3xl mx-auto px-4 py-4 space-y-4">
      <div className="bg-white rounded-2xl p-5 shadow-sm space-y-4">
        <button onClick={() => inputRef.current?.click()} disabled={busy}
          className="w-full border-2 border-dashed border-orange-300 rounded-2xl py-8 text-orange-600 font-bold text-sm bg-orange-50/50">
          📷 Choose photos {files.length > 0 && `(${files.length} selected)`}
        </button>
        <input ref={inputRef} type="file" accept="image/*" multiple className="hidden"
          onChange={e => { setFiles(prev => [...prev, ...Array.from(e.target.files || [])]); e.target.value = ''; }} />
        {previews.length > 0 && (
          <div className="grid grid-cols-4 gap-2">
            {previews.map((u, i) => (
              <div key={u} className="relative aspect-square rounded-lg overflow-hidden bg-gray-100">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={u} alt="" className="w-full h-full object-cover" />
                {!busy && <button onClick={() => setFiles(f => f.filter((_, j) => j !== i))} className="absolute top-1 right-1 bg-black/60 text-white w-5 h-5 rounded-full text-xs leading-5">×</button>}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="bg-white rounded-2xl p-5 shadow-sm space-y-3">
        <datalist id="g-themes">{themes.map(t => <option key={t} value={t} />)}</datalist>
        <datalist id="g-cities">{CITIES.map(t => <option key={t} value={t} />)}</datalist>
        <div className="grid grid-cols-2 gap-3">
          <div><label className={labelCls}>Occasion *</label>
            <select className={inputCls} value={occasion} onChange={e => setOccasion(e.target.value)}>{OCCASIONS.map(o => <option key={o}>{o}</option>)}</select></div>
          <div><label className={labelCls}>Theme</label>
            <input list="g-themes" className={inputCls} placeholder="Dinosaur, Rose setup…" value={theme} onChange={e => setTheme(e.target.value)} /></div>
          <div><label className={labelCls}>City</label>
            <input list="g-cities" className={inputCls} value={city} onChange={e => setCity(e.target.value)} /></div>
          <div><label className={labelCls}>Event date</label>
            <input type="date" className={inputCls} value={eventDate} onChange={e => setEventDate(e.target.value)} /></div>
          <div className="col-span-2"><label className={labelCls}>Package price (₹, optional)</label>
            <input inputMode="numeric" className={inputCls} value={price} onChange={e => setPrice(e.target.value)} /></div>
        </div>
        <div><label className={labelCls}>Notes (what was included, size, balloons colours…)</label>
          <textarea rows={2} className={inputCls + ' resize-none'} value={notes} onChange={e => setNotes(e.target.value)} /></div>
        <p className="text-[11px] text-amber-700 bg-amber-50 rounded-lg px-3 py-2">
          Photos are stored on public links. Do not add client names or phone numbers, and avoid close-ups of people or children&apos;s faces.
        </p>
      </div>

      {error && <div className="bg-red-50 text-red-600 text-sm rounded-xl px-4 py-3">{error}</div>}
      <button onClick={upload} disabled={busy || !files.length}
        className="w-full bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white font-bold py-4 rounded-xl text-sm shadow-md">
        {busy ? `Uploading ${progress + 1} of ${files.length}… keep this page open` : `⬆ Upload ${files.length || ''} photo${files.length === 1 ? '' : 's'}`}
      </button>
    </div>
  );
}

// ───────────────────────────── Viewer / share ─────────────────────────────
function Viewer({ ev, themes, onClose, onChanged, api }: {
  ev: EventGroup; themes: string[]; onClose: () => void; onChanged: (p: Photo[]) => void; api: Api;
}) {
  const c = ev.cover;
  const [picked, setPicked] = useState<Set<string>>(() => new Set(ev.photos.map(p => p.id)));
  const [current, setCurrent] = useState(0);
  const [blobs, setBlobs] = useState<Record<string, File>>({});
  const [msg, setMsg] = useState('');
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({ title: c.title, occasion: c.occasion, theme: c.theme, city: c.city, eventDate: c.eventDate, price: c.price, notes: c.notes });
  const scroller = useRef<HTMLDivElement>(null);

  // Warm the real files in the background so "Share photos" is instant when tapped
  useEffect(() => {
    let dead = false;
    ev.photos.forEach(async p => {
      try {
        const b = await (await fetch(p.url)).blob();
        if (!dead) setBlobs(s => ({ ...s, [p.id]: new File([b], `${(p.title || '12th Hour Events').replace(/[^\w ]+/g, '')}-${p.id}.jpg`, { type: 'image/jpeg' }) }));
      } catch { /* sharing falls back to links */ }
    });
    return () => { dead = true; };
  }, [ev.photos]);

  const chosen = ev.photos.filter(p => picked.has(p.id));
  const caption = [c.title || `${c.theme} ${c.occasion} Decoration`, c.city && `📍 ${c.city}`, c.price && `Package from ₹${c.price}`].filter(Boolean).join('\n');
  const ready = chosen.length > 0 && chosen.every(p => blobs[p.id]);

  const share = async () => {
    const files = chosen.map(p => blobs[p.id]).filter(Boolean);
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    try {
      if (files.length && nav.canShare?.({ files })) { await navigator.share({ files, text: caption }); return; }
    } catch (e) { if ((e as Error).name === 'AbortError') return; }
    waLinks();
  };
  const waLinks = () => {
    const text = `${caption}\n\n${chosen.map(p => p.url).join('\n')}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
  };
  const copyLinks = async () => {
    try { await navigator.clipboard.writeText(`${caption}\n\n${chosen.map(p => p.url).join('\n')}`); setMsg('Links copied'); }
    catch { setMsg('Could not copy'); }
    setTimeout(() => setMsg(''), 2000);
  };
  const toggle = (id: string) => setPicked(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const goTo = (i: number) => { setCurrent(i); const el = scroller.current; if (el) el.scrollTo({ left: el.clientWidth * i, behavior: 'smooth' }); };

  const save = async () => {
    setBusy(true);
    try {
      const d = await api('PATCH', '', JSON.stringify({ eventId: ev.eventId, ...f, price: f.price.replace(/[^\d]/g, '') }), true);
      onChanged(d.photos || []); setEditing(false); setMsg('Saved');
    } catch (e) { setMsg(e instanceof Error ? e.message : 'Failed'); }
    setBusy(false); setTimeout(() => setMsg(''), 2500);
  };
  const remove = async (p: Photo) => {
    if (!window.confirm('Delete this photo permanently?')) return;
    setBusy(true);
    try {
      const d = await api('DELETE', `?id=${encodeURIComponent(p.id)}`);
      onChanged(d.photos || []);
      if (ev.photos.length === 1) onClose();
    } catch (e) { setMsg(e instanceof Error ? e.message : 'Failed'); }
    setBusy(false);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/95 flex flex-col text-white" role="dialog" aria-modal="true">
      <div className="flex items-start justify-between gap-3 px-4 py-3">
        <div className="min-w-0">
          <div className="font-bold text-sm leading-tight">{c.title || `${c.theme} ${c.occasion}`}</div>
          <div className="text-[11px] text-white/60 mt-0.5">{[c.city, fmtDate(c.eventDate), c.price && `₹${c.price}`].filter(Boolean).join(' · ')}</div>
        </div>
        <button onClick={onClose} className="shrink-0 bg-white/15 w-9 h-9 rounded-full text-lg" aria-label="Close">×</button>
      </div>

      <div ref={scroller} className="flex-1 min-h-0 flex overflow-x-auto snap-x snap-mandatory"
        onScroll={e => { const el = e.currentTarget; setCurrent(Math.round(el.scrollLeft / el.clientWidth)); }}>
        {ev.photos.map(p => (
          <div key={p.id} className="snap-center shrink-0 w-full h-full flex items-center justify-center relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.url} alt={p.title} className="max-w-full max-h-full object-contain" />
            <button onClick={() => toggle(p.id)}
              className={`absolute top-2 left-3 px-3 py-1.5 rounded-full text-xs font-bold ${picked.has(p.id) ? 'bg-green-500 text-white' : 'bg-white/20 text-white'}`}>
              {picked.has(p.id) ? '✓ Selected' : 'Select'}
            </button>
            <button onClick={() => remove(p)} disabled={busy} className="absolute top-2 right-3 px-3 py-1.5 rounded-full text-xs font-bold bg-red-500/80">🗑</button>
          </div>
        ))}
      </div>

      {ev.photos.length > 1 && (
        <div className="flex gap-2 overflow-x-auto px-4 py-2">
          {ev.photos.map((p, i) => (
            <button key={p.id} onClick={() => goTo(i)} className={`relative shrink-0 w-14 h-14 rounded-lg overflow-hidden border-2 ${i === current ? 'border-orange-400' : 'border-transparent'} ${picked.has(p.id) ? '' : 'opacity-40'}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.thumb} alt="" className="w-full h-full object-cover" />
            </button>
          ))}
        </div>
      )}

      {c.notes && !editing && <div className="px-4 pb-1 text-[11px] text-white/70 line-clamp-2">{c.notes}</div>}

      {editing ? (
        <div className="bg-white text-gray-800 rounded-t-2xl p-4 space-y-2 max-h-[60vh] overflow-y-auto">
          <datalist id="v-themes">{themes.map(t => <option key={t} value={t} />)}</datalist>
          <input className={inputCls} placeholder="Title" value={f.title} onChange={e => setF({ ...f, title: e.target.value })} />
          <div className="grid grid-cols-2 gap-2">
            <select className={inputCls} value={f.occasion} onChange={e => setF({ ...f, occasion: e.target.value })}>{[...new Set([...OCCASIONS, f.occasion])].filter(Boolean).map(o => <option key={o}>{o}</option>)}</select>
            <input list="v-themes" className={inputCls} placeholder="Theme" value={f.theme} onChange={e => setF({ ...f, theme: e.target.value })} />
            <input className={inputCls} placeholder="City" value={f.city} onChange={e => setF({ ...f, city: e.target.value })} />
            <input type="date" className={inputCls} value={f.eventDate} onChange={e => setF({ ...f, eventDate: e.target.value })} />
            <input inputMode="numeric" className={inputCls + ' col-span-2'} placeholder="Price ₹" value={f.price} onChange={e => setF({ ...f, price: e.target.value })} />
          </div>
          <textarea rows={2} className={inputCls + ' resize-none'} placeholder="Notes" value={f.notes} onChange={e => setF({ ...f, notes: e.target.value })} />
          <div className="flex gap-2">
            <button onClick={() => setEditing(false)} className="flex-1 py-3 rounded-xl bg-gray-100 text-sm font-bold">Cancel</button>
            <button onClick={save} disabled={busy} className="flex-1 py-3 rounded-xl bg-orange-500 text-white text-sm font-bold">{busy ? 'Saving…' : 'Save details'}</button>
          </div>
        </div>
      ) : (
        <div className="px-4 pt-2 pb-5 space-y-2" style={{ paddingBottom: 'max(20px, env(safe-area-inset-bottom, 0px))' }}>
          {msg && <div className="text-center text-xs text-green-300">{msg}</div>}
          <button onClick={share} disabled={!chosen.length}
            className="w-full bg-green-500 disabled:opacity-40 text-white font-bold py-3.5 rounded-xl text-sm">
            📲 Share {chosen.length} photo{chosen.length === 1 ? '' : 's'} {chosen.length > 0 && !ready && <span className="font-normal opacity-80">(getting ready…)</span>}
          </button>
          <div className="grid grid-cols-3 gap-2">
            <button onClick={waLinks} disabled={!chosen.length} className="py-2.5 rounded-xl bg-white/15 text-xs font-bold disabled:opacity-40">💬 WhatsApp links</button>
            <button onClick={copyLinks} disabled={!chosen.length} className="py-2.5 rounded-xl bg-white/15 text-xs font-bold disabled:opacity-40">🔗 Copy links</button>
            <button onClick={() => setEditing(true)} className="py-2.5 rounded-xl bg-white/15 text-xs font-bold">✏️ Edit</button>
          </div>
        </div>
      )}
    </div>
  );
}
