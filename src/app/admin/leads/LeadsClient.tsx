'use client';
import { useState, useEffect, useCallback, useRef } from 'react';
import { LEADS_URL } from '@/lib/config';
import { fetchProducts, getPrice, type Product as SiteProduct } from '@/lib/products';

const CITIES = ['Delhi','Mumbai','Bangalore','Hyderabad','Pune','Chennai','Kolkata','Noida','Gurgaon','Faridabad','Ghaziabad','Thane','Lucknow','Ahmedabad'];
const TIME_SLOTS = [
  '9:00 AM','9:30 AM',
  '10:00 AM','10:30 AM',
  '11:00 AM','11:30 AM',
  '12:00 PM','12:30 PM',
  '1:00 PM','1:30 PM',
  '2:00 PM','2:30 PM',
  '3:00 PM','3:30 PM',
  '4:00 PM','4:30 PM',
  '5:00 PM','5:30 PM',
  '6:00 PM','6:30 PM',
  '7:00 PM','7:30 PM',
  '8:00 PM','8:30 PM',
  '9:00 PM','9:30 PM',
  '10:00 PM',
];

const ADMIN_PIN = '12he2024';

function cleanTs(ts: string) {
  if (!ts) return ts;
  return ts.replace(/\s*GMT[+-]\d{4}\s*\([^)]*\)/g, '').trim();
}

const DEFAULT_AGENTS = ['Satya', 'Mahesh', 'Chaitanya'];

function getAgents(): string[] {
  try { const r = localStorage.getItem('12he_agents'); if (r) return JSON.parse(r); } catch { /**/ }
  return DEFAULT_AGENTS;
}
function saveAgents(a: string[]) {
  try { localStorage.setItem('12he_agents', JSON.stringify(a)); } catch { /**/ }
}

// ── Status config ─────────────────────────────────────────────────────────────
const STATUS_META: Record<string, { label: string; rowBg: string; rowText: string; badge: string; badgeText: string }> = {
  initiations: { label: 'Initiations',          rowBg: '#fff9db', rowText: '#7a5c00', badge: '#f59e0b', badgeText: '#fff' },
  followups:   { label: 'Follow Ups',            rowBg: '#e0f0ff', rowText: '#004080', badge: '#2563eb', badgeText: '#fff' },
  booked:      { label: 'Booked',                rowBg: '#d1fae5', rowText: '#065f46', badge: '#059669', badgeText: '#fff' },
  cancelled:   { label: 'Cancelled',             rowBg: '#ffe4e4', rowText: '#7f0000', badge: '#dc2626', badgeText: '#fff' },
};

const CANCEL_REASONS = [
  'Price Issue',
  'Duplicate',
  'Not Responding',
  'Fake Lead',
  'Service Not Available',
  'Immediate Enquiry',
];

function sMeta(s: string) {
  const v = (s || '').toLowerCase().replace(/[^a-z]/g, '');
  const key = (!v || v === 'new') ? 'initiations' : v;
  return STATUS_META[key] || STATUS_META['initiations'];
}

// ── Source helpers ────────────────────────────────────────────────────────────
type SourceType = 'google' | 'whatsapp' | 'soft-capture' | 'direct' | 'social' | 'other';

function parseSource(source: string): SourceType {
  const s = (source || '').toLowerCase();
  if (s === 'soft-capture') return 'soft-capture';
  if (s.includes('google') || s.includes('cpc') || s.includes('gclid')) return 'google';
  if (s.includes('whatsapp') || s === 'enquiry') return 'whatsapp';
  if (s.includes('social') || s.includes('instagram') || s.includes('facebook') || s.includes('meta')) return 'social';
  if (s === 'website' || s === 'direct' || s === 'product_page' || s === 'enquiry') return 'direct';
  return 'other';
}

const SOURCE_META: Record<SourceType, { label: string; badge: string; text: string; emoji: string }> = {
  'google':       { label: 'Google Ads', badge: '#dbeafe', text: '#1d4ed8', emoji: '🔍' },
  'whatsapp':     { label: 'WhatsApp',   badge: '#d1fae5', text: '#065f46', emoji: '💬' },
  'soft-capture': { label: 'Soft Capture (typed phone)', badge: '#fef3c7', text: '#92400e', emoji: '👆' },
  'direct':       { label: 'Website / Product Page', badge: '#fee2e2', text: '#991b1b', emoji: '🌐' },
  'social':       { label: 'Social Media', badge: '#fce7f3', text: '#9d174d', emoji: '📱' },
  'other':        { label: 'Other', badge: '#f3f4f6', text: '#374151', emoji: '📌' },
};

// ── Lead type ─────────────────────────────────────────────────────────────────
type Lead = {
  row: number;
  timestamp: string;
  name: string;
  phone: string;
  product: string;
  date: string;
  timeslot: string;
  venue: string;
  city: string;
  notes: string;
  source: string;
  status: string;
  assignee: string;
  crmNotes: string;
  followup: string;
  // UTM fields (from Google Ads)
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_term?: string;
  // extra CRM fields stored in crmNotes as JSON prefix
  passTo?: string;
  cancelReason?: string;
  // Booking financial fields
  amount?: string;
  vendorAmount?: string;
  profit?: string;
  advance?: string;
};

function leadId(row: number) { return String(100000 + row); }

function fmtDate(ts: string) {
  if (!ts) return '—';
  const d = new Date(cleanTs(ts));
  if (isNaN(d.getTime())) return ts;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) + ' ' +
    d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }).toUpperCase() + ' ' +
    d.toLocaleDateString('en-IN', { weekday: 'short' });
}

function mapsUrl(venue: string, city: string) {
  if (!venue && !city) return null;
  return `https://maps.google.com/?q=${encodeURIComponent([venue, city].filter(Boolean).join(', '))}`;
}

// ── JSONP helpers ─────────────────────────────────────────────────────────────
function getLeadsFromSheet(url: string): Promise<Lead[]> {
  return new Promise<Lead[]>((resolve) => {
    const cb = '_leadsCallback_' + Date.now();
    (window as any)[cb] = (data: { leads: Lead[] }) => {
      delete (window as any)[cb]; document.head.removeChild(script); resolve(data?.leads || []);
    };
    const script = document.createElement('script');
    script.src = `${url}?action=getLeads&callback=${cb}&t=${Date.now()}`;
    script.onerror = () => { delete (window as any)[cb]; resolve([]); };
    document.head.appendChild(script);
  });
}

function updateLeadInSheet(url: string, row: number, field: string, value: string) {
  return new Promise<void>((resolve) => {
    const cb = '_leadUpdate_' + Date.now();
    (window as any)[cb] = () => { delete (window as any)[cb]; document.head.removeChild(script); resolve(); };
    const script = document.createElement('script');
    script.src = `${url}?action=updateLead&row=${row}&field=${encodeURIComponent(field)}&value=${encodeURIComponent(value)}&callback=${cb}`;
    script.onerror = () => { delete (window as any)[cb]; resolve(); };
    document.head.appendChild(script);
  });
}

// ── Create lead JSONP ─────────────────────────────────────────────────────────
function createLeadInSheet(url: string, payload: Record<string, string>): Promise<void> {
  return new Promise<void>((resolve) => {
    const cb = '_createLead_' + Date.now();
    (window as any)[cb] = () => { delete (window as any)[cb]; document.head.removeChild(script); resolve(); };
    const script = document.createElement('script');
    const qs = new URLSearchParams({ ...payload, action: 'createLead', callback: cb }).toString();
    script.src = `${url}?${qs}`;
    script.onerror = () => { delete (window as any)[cb]; resolve(); };
    document.head.appendChild(script);
  });
}

// ── Booking types ─────────────────────────────────────────────────────────────
type BookingProduct = { id: string; name: string; price: number; vendorPrice: number; description: string; category: string };
type BookingItem = { product: BookingProduct; qty: number; customPrice: number; vendorPrice: number };

function formatINR(n: number) {
  return '₹' + n.toLocaleString('en-IN');
}

// ── Custom Product Modal ───────────────────────────────────────────────────────
function CustomProductModal({ onAdd, onClose }: {
  onAdd: (p: BookingProduct) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Custom');
  const [price, setPrice] = useState('');
  const [vendorPrice, setVendorPrice] = useState('');
  const [description, setDescription] = useState('');

  const handleAdd = () => {
    if (!name.trim() || !price) return;
    onAdd({
      id: 'C-' + Date.now().toString().slice(-6),
      name: name.trim(),
      category: category || 'Custom',
      price: parseFloat(price) || 0,
      vendorPrice: parseFloat(vendorPrice) || 0,
      description: description.trim(),
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[10000] bg-black/70 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-4" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-gray-800 text-base">➕ Add Custom Product</h3>
          <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-full bg-gray-100 hover:bg-gray-200">✕</button>
        </div>
        <div className="space-y-3">
          <div>
            <label className="text-xs font-semibold text-gray-600 mb-1 block">Product Name *</label>
            <input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Custom Neon Sign"
              className="w-full border-2 border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-400" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-gray-600 mb-1 block">Category</label>
              <input value={category} onChange={e => setCategory(e.target.value)} placeholder="Custom"
                className="w-full border-2 border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-400" />
            </div>
            <div>
              <label className="text-xs font-semibold text-gray-600 mb-1 block">Customer Price (₹) *</label>
              <input type="number" value={price} onChange={e => setPrice(e.target.value)} placeholder="0"
                className="w-full border-2 border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-400" />
            </div>
            <div>
              <label className="text-xs font-semibold text-gray-600 mb-1 block">Vendor Price (₹)</label>
              <input type="number" value={vendorPrice} onChange={e => setVendorPrice(e.target.value)} placeholder="0"
                className="w-full border-2 border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-400" />
            </div>
          </div>
          <div>
            <label className="text-xs font-semibold text-gray-600 mb-1 block">Description (optional)</label>
            <textarea value={description} onChange={e => setDescription(e.target.value)} placeholder="Brief description…" rows={2}
              className="w-full border-2 border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-400 resize-none" />
          </div>
        </div>
        <button onClick={handleAdd} disabled={!name.trim() || !price}
          className="w-full bg-orange-500 hover:bg-orange-600 disabled:opacity-40 text-white font-bold py-3 rounded-xl transition text-sm">
          ➕ Add to Quotation
        </button>
      </div>
    </div>
  );
}

// ── Booking Modal ─────────────────────────────────────────────────────────────
function BookingModal({ lead, onClose, onBooked }: {
  lead: Lead;
  onClose: () => void;
  onBooked?: (totalAmount: number, vendorAmount: number, profit: number, advance: number) => void;
}) {
  const [items, setItems] = useState<BookingItem[]>([]);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [discount, setDiscount] = useState('');
  const [advance, setAdvance] = useState('');
  const [step, setStep] = useState<'build' | 'confirm' | 'booked'>('build');
  const [booking, setBooking] = useState(false);
  const [showCustomModal, setShowCustomModal] = useState(false);
  const [invoiceNo] = useState('INV-' + Date.now().toString().slice(-6));

  // ── Live products from site ────────────────────────────────────────────────
  const [siteProducts, setSiteProducts] = useState<BookingProduct[]>([]);
  const [productsLoading, setProductsLoading] = useState(true);

  // ── Editable lead details ──────────────────────────────────────────────────
  const [editLead, setEditLead] = useState({
    name: lead.name || '',
    phone: lead.phone || '',
    city: lead.city || '',
    date: lead.date || '',
    timeslot: lead.timeslot || '',
    venue: lead.venue || '',
    product: lead.product || '',
    notes: lead.notes || '',
  });
  const setL = (k: string, v: string) => setEditLead(p => ({ ...p, [k]: v }));

  useEffect(() => {
    fetchProducts().then(prods => {
      // De-duplicate by id (cats2 expansion creates dupes)
      const seen = new Set<string>();
      const unique = prods.filter(p => {
        if (seen.has(p.id)) return false;
        seen.add(p.id);
        return true;
      });
      setSiteProducts(unique.map(p => ({
        id: p.id,
        name: p.name,
        category: p.cat || 'Other',
        price: parseFloat(p.price) || 0,
        vendorPrice: 0,
        description: (p.incs || []).slice(0, 3).join(', '),
      })));
      setProductsLoading(false);
    }).catch(() => setProductsLoading(false));
  }, []);

  const categories = ['All', ...Array.from(new Set(siteProducts.map(p => p.category))).sort()];

  const filtered = siteProducts.filter(p => {
    const matchCat = categoryFilter === 'All' || p.category === categoryFilter;
    const matchSearch = !search || p.name.toLowerCase().includes(search.toLowerCase()) || p.category.toLowerCase().includes(search.toLowerCase());
    return matchCat && matchSearch;
  });

  const addProduct = (p: BookingProduct) => {
    setItems(prev => {
      const ex = prev.find(i => i.product.id === p.id);
      if (ex) return prev.map(i => i.product.id === p.id ? { ...i, qty: i.qty + 1 } : i);
      return [...prev, { product: p, qty: 1, customPrice: p.price, vendorPrice: p.vendorPrice }];
    });
  };

  const removeItem = (id: string) => setItems(prev => prev.filter(i => i.product.id !== id));
  const updateQty = (id: string, qty: number) => setItems(prev => prev.map(i => i.product.id === id ? { ...i, qty: Math.max(1, qty) } : i));
  const updatePrice = (id: string, price: number) => setItems(prev => prev.map(i => i.product.id === id ? { ...i, customPrice: price } : i));
  const updateVendor = (id: string, v: number) => setItems(prev => prev.map(i => i.product.id === id ? { ...i, vendorPrice: v } : i));

  const subtotal = items.reduce((s, i) => s + i.customPrice * i.qty, 0);
  const vendorTotal = items.reduce((s, i) => s + i.vendorPrice * i.qty, 0);
  const discountNum = parseFloat(discount) || 0;
  const advanceNum = parseFloat(advance) || 0;
  const total = subtotal - discountNum;
  const profit = total - vendorTotal;
  const balance = total - advanceNum;

  const fmtDateInv = (d: string) => {
    if (!d) return '—';
    const parsed = new Date(d);
    if (isNaN(parsed.getTime())) return d;
    return parsed.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
  };

  const handleConfirmBook = async () => {
    setBooking(true);
    // 1. Print invoice
    printInvoiceHtml();
    // 2. Update lead: status → booked + amounts
    if (onBooked) {
      onBooked(total, vendorTotal, profit, advanceNum);
    }
    setStep('booked');
    setBooking(false);
  };

  const printInvoiceHtml = () => {
    const rows = items.map((item, idx) => `
      <tr>
        <td style="padding:10px 12px;color:#9ca3af;font-size:12px;border-bottom:1px solid #f3f4f6">${idx + 1}</td>
        <td style="padding:10px 12px;color:#374151;border-bottom:1px solid #f3f4f6">
          <div style="font-weight:600">${item.product.name}</div>
          ${item.product.description ? `<div style="font-size:11px;color:#9ca3af;margin-top:2px">${item.product.description.slice(0, 90)}</div>` : ''}
        </td>
        <td style="padding:10px 12px;text-align:center;color:#6b7280;border-bottom:1px solid #f3f4f6">${item.qty}</td>
        <td style="padding:10px 12px;text-align:right;color:#6b7280;border-bottom:1px solid #f3f4f6">${formatINR(item.customPrice)}</td>
        <td style="padding:10px 12px;text-align:right;font-weight:600;color:#1f2937;border-bottom:1px solid #f3f4f6">${formatINR(item.customPrice * item.qty)}</td>
      </tr>`).join('');
    const balColor = balance > 0 ? '#dc2626' : '#16a34a';
    const balBg = balance > 0 ? '#fef2f2' : '#f0fdf4';
    const safeLeadName = (editLead.name || 'Customer').replace(/\s+/g, '-').replace(/[^a-zA-Z0-9-]/g, '');
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8">
      <title>12HE-Invoice-${safeLeadName}-${invoiceNo}</title>
      <style>*{margin:0;padding:0;box-sizing:border-box}body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;background:#fff;color:#1f2937}@page{margin:15mm;size:A4}</style>
    </head><body><div style="max-width:720px;margin:0 auto;background:#fff;">
      <div style="background:linear-gradient(135deg,#f97316,#ef4444);padding:32px;color:#fff;">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;">
          <div>
            <div style="font-size:22px;font-weight:800;">🎉 12th Hour Events</div>
            <div style="font-size:13px;margin-top:4px;color:rgba(255,255,255,0.8);">Premium Party Decoration Experts</div>
            <div style="font-size:11px;margin-top:10px;color:rgba(255,255,255,0.7);line-height:1.8;">📞 +91 80735 52837<br>📧 12thhourevents@gmail.com<br>🌐 12thhourevents.in</div>
          </div>
          <div style="text-align:right;">
            <div style="font-size:11px;text-transform:uppercase;letter-spacing:1px;color:rgba(255,255,255,0.7);font-weight:600;">Invoice</div>
            <div style="font-size:20px;font-weight:800;margin-top:4px;">${invoiceNo}</div>
            <div style="font-size:11px;color:rgba(255,255,255,0.7);margin-top:4px;">Date: ${new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</div>
          </div>
        </div>
      </div>
      <div style="padding:32px;">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:24px;margin-bottom:28px;">
          <div>
            <div style="font-size:10px;font-weight:700;color:#9ca3af;text-transform:uppercase;letter-spacing:1px;margin-bottom:8px;">Bill To</div>
            <div style="font-size:15px;font-weight:700;">${editLead.name || '—'}</div>
            <div style="font-size:13px;color:#4b5563;margin-top:3px;">📞 ${editLead.phone || ''}</div>
            ${editLead.venue ? `<div style="font-size:12px;color:#6b7280;margin-top:3px;">📍 ${editLead.venue}</div>` : ''}
          </div>
          <div>
            <div style="font-size:10px;font-weight:700;color:#9ca3af;text-transform:uppercase;letter-spacing:1px;margin-bottom:8px;">Event Details</div>
            ${editLead.date ? `<div style="font-size:13px;color:#374151;">📅 ${fmtDateInv(editLead.date)}${editLead.timeslot ? `, ${editLead.timeslot}` : ''}</div>` : ''}
            ${editLead.city ? `<div style="font-size:13px;color:#374151;margin-top:2px;">📍 ${editLead.city}</div>` : ''}
            ${editLead.product ? `<div style="font-size:12px;color:#6b7280;margin-top:2px;">${editLead.product}</div>` : ''}
          </div>
        </div>
        <table style="width:100%;border-collapse:collapse;margin-bottom:24px;">
          <thead><tr style="background:#fff7ed;">
            <th style="text-align:left;padding:9px 12px;font-size:11px;font-weight:700;color:#c2410c;text-transform:uppercase;">#</th>
            <th style="text-align:left;padding:9px 12px;font-size:11px;font-weight:700;color:#c2410c;text-transform:uppercase;">Description</th>
            <th style="text-align:center;padding:9px 12px;font-size:11px;font-weight:700;color:#c2410c;text-transform:uppercase;">Qty</th>
            <th style="text-align:right;padding:9px 12px;font-size:11px;font-weight:700;color:#c2410c;text-transform:uppercase;">Rate</th>
            <th style="text-align:right;padding:9px 12px;font-size:11px;font-weight:700;color:#c2410c;text-transform:uppercase;">Amount</th>
          </tr></thead>
          <tbody>${rows || '<tr><td colspan="5" style="text-align:center;padding:16px;color:#9ca3af;">No items</td></tr>'}</tbody>
        </table>
        <div style="display:flex;justify-content:flex-end;margin-bottom:24px;">
          <div style="width:280px;">
            <div style="display:flex;justify-content:space-between;padding:6px 0;font-size:13px;border-bottom:1px solid #f3f4f6;">
              <span style="color:#6b7280;">Subtotal</span><span style="font-weight:600;">${formatINR(subtotal)}</span>
            </div>
            ${discountNum > 0 ? `<div style="display:flex;justify-content:space-between;padding:6px 0;font-size:13px;border-bottom:1px solid #f3f4f6;"><span style="color:#6b7280;">Discount</span><span style="font-weight:600;color:#dc2626;">− ${formatINR(discountNum)}</span></div>` : ''}
            <div style="display:flex;justify-content:space-between;padding:6px 0;font-size:13px;border-bottom:1px solid #f3f4f6;">
              <span style="color:#6b7280;">Total</span><span style="font-weight:700;font-size:15px;">${formatINR(total)}</span>
            </div>
            <div style="display:flex;justify-content:space-between;padding:6px 0;font-size:13px;">
              <span style="color:#6b7280;">Advance Paid</span><span style="font-weight:600;color:#16a34a;">− ${formatINR(advanceNum)}</span>
            </div>
            <div style="display:flex;justify-content:space-between;padding:10px 12px;font-size:15px;font-weight:800;background:${balBg};border-radius:10px;margin-top:4px;">
              <span style="color:${balColor};">Balance Due</span>
              <span style="color:${balColor};">${formatINR(Math.abs(balance))}${balance < 0 ? ' (Extra)' : ''}</span>
            </div>
          </div>
        </div>
        ${editLead.notes ? `<div style="border:1px solid #f3f4f6;border-radius:10px;padding:12px 16px;margin-bottom:20px;"><div style="font-size:10px;font-weight:700;color:#9ca3af;text-transform:uppercase;margin-bottom:4px;">Notes</div><div style="font-size:12px;color:#374151;">${editLead.notes}</div></div>` : ''}
        <div style="border-top:1px solid #f3f4f6;padding-top:16px;text-align:center;">
          <div style="font-size:12px;color:#9ca3af;">Thank you for choosing 12th Hour Events!</div>
          <div style="font-size:11px;color:#d1d5db;margin-top:4px;">WhatsApp: +91 80735 52837 · 12thhourevents@gmail.com</div>
          <div style="display:inline-block;background:#fff7ed;color:#ea580c;font-size:11px;font-weight:600;padding:6px 14px;border-radius:999px;margin-top:10px;">🎉 12thhourevents.in</div>
        </div>
      </div>
    </div>
    <script>window.onload=function(){document.title="12HE-Invoice-${safeLeadName}-${invoiceNo}";window.print();};</script>
    </body></html>`;
    const win = window.open('', '_blank');
    if (win) { win.document.write(html); win.document.close(); }
  };

  const TIME_SLOTS_BOOKING = [
    '6:00 AM','6:30 AM',
    '7:00 AM','7:30 AM',
    '8:00 AM','8:30 AM',
    '9:00 AM','9:30 AM',
    '10:00 AM','10:30 AM',
    '11:00 AM','11:30 AM',
    '12:00 PM','12:30 PM',
    '1:00 PM','1:30 PM',
    '2:00 PM','2:30 PM',
    '3:00 PM','3:30 PM',
    '4:00 PM','4:30 PM',
    '5:00 PM','5:30 PM',
    '6:00 PM','6:30 PM',
    '7:00 PM','7:30 PM',
    '8:00 PM','8:30 PM',
    '9:00 PM','9:30 PM',
    '10:00 PM',
  ];
  const VENUE_TYPES = ['Home','Hall','Hotel','Farmhouse','Restaurant','Resort','Office','Outdoor','Other'];

  return (
    <>
      <div className="fixed inset-0 z-[9999] bg-black/60 backdrop-blur-sm flex flex-col" onClick={onClose}>
        <div className="relative flex flex-col flex-1 bg-white m-2 sm:m-4 rounded-2xl overflow-hidden shadow-2xl max-h-[96vh]"
          onClick={e => e.stopPropagation()}>

          {/* Header */}
          <div className="bg-gray-900 text-white px-5 py-3 flex items-center justify-between flex-shrink-0">
            <div>
              <h2 className="font-bold text-base">📋 Quotation — {editLead.name || 'Customer'}</h2>
              <p className="text-xs text-gray-400">{editLead.phone} · {editLead.city} · {editLead.date || 'Date TBD'}</p>
            </div>
            <div className="flex items-center gap-2">
              {step === 'booked' && (
                <span className="text-xs bg-green-600 text-white px-3 py-1 rounded-full font-bold animate-pulse">✅ BOOKED!</span>
              )}
              <button onClick={onClose} className="w-9 h-9 flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20 text-lg">✕</button>
            </div>
          </div>

          <div className="flex flex-1 overflow-hidden min-h-0">
            {/* LEFT — Product catalog */}
            <div className="w-[55%] border-r border-gray-200 flex flex-col overflow-hidden">
              {/* Search + category tabs + custom product button */}
              <div className="p-3 border-b border-gray-100 space-y-2 flex-shrink-0">
                <div className="flex gap-2">
                  <input value={search} onChange={e => setSearch(e.target.value)}
                    placeholder="🔍 Search all products…"
                    className="flex-1 border border-gray-200 rounded-xl px-4 py-2 text-sm outline-none focus:border-orange-400" />
                  <button onClick={() => setShowCustomModal(true)}
                    className="flex-shrink-0 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-3 py-2 rounded-xl transition flex items-center gap-1">
                    ➕ Custom
                  </button>
                </div>
                <div className="flex gap-1 flex-wrap max-h-16 overflow-y-auto">
                  {categories.map(c => (
                    <button key={c} onClick={() => setCategoryFilter(c)}
                      className={`text-xs px-2.5 py-1 rounded-full border font-semibold transition flex-shrink-0 ${
                        categoryFilter === c
                          ? 'bg-orange-500 border-orange-500 text-white'
                          : 'border-gray-200 text-gray-500 hover:border-orange-300'
                      }`}>{c}</button>
                  ))}
                </div>
              </div>

              {/* Product grid */}
              <div className="overflow-y-auto flex-1 p-3">
                {productsLoading ? (
                  <div className="flex flex-col items-center justify-center h-40 text-gray-400">
                    <div className="w-8 h-8 border-4 border-orange-200 border-t-orange-500 rounded-full animate-spin mb-3" />
                    <p className="text-sm">Loading all products…</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    {filtered.map(p => {
                      const inCart = items.find(i => i.product.id === p.id);
                      return (
                        <div key={p.id} onClick={() => addProduct(p)}
                          className={`relative rounded-xl border-2 p-2.5 cursor-pointer transition hover:shadow-md hover:scale-[1.01] ${
                            inCart ? 'border-orange-400 bg-orange-50 shadow-md' : 'border-gray-200 bg-white hover:border-orange-300'
                          }`}>
                          {inCart && (
                            <span className="absolute top-2 right-2 bg-orange-500 text-white text-[10px] font-bold w-5 h-5 rounded-full flex items-center justify-center">
                              {inCart.qty}
                            </span>
                          )}
                          <span className="text-[9px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded bg-gray-100 text-gray-500 mb-1 inline-block">
                            {p.category}
                          </span>
                          <p className="text-xs font-bold text-gray-800 leading-tight pr-6">{p.name}</p>
                          {p.description && <p className="text-[10px] text-gray-400 mt-0.5 line-clamp-1">{p.description}</p>}
                          <p className="text-sm font-bold text-orange-600 mt-1">{formatINR(p.price)}</p>
                        </div>
                      );
                    })}
                    {filtered.length === 0 && !productsLoading && (
                      <div className="col-span-2 text-center py-10 text-gray-400">
                        <p className="text-3xl mb-2">🔍</p>
                        <p className="text-sm">No products found</p>
                        <button onClick={() => setShowCustomModal(true)}
                          className="mt-3 text-xs bg-blue-50 text-blue-600 font-semibold px-4 py-2 rounded-xl hover:bg-blue-100">
                          ➕ Add as Custom Product
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
              <div className="border-t border-gray-100 px-3 py-2 flex-shrink-0 text-[10px] text-gray-400 text-center">
                {siteProducts.length} products loaded from site
              </div>
            </div>

            {/* RIGHT — Editable Lead Details + Line items */}
            <div className="w-[45%] flex flex-col overflow-hidden">
              {/* Editable Lead Details */}
              <div className="bg-blue-50 border-b border-blue-100 px-3 py-2.5 flex-shrink-0 overflow-y-auto max-h-[42%]">
                <p className="text-[10px] font-bold text-blue-700 uppercase tracking-wide mb-2">Lead Details</p>
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[9px] font-bold text-blue-600 uppercase tracking-wide">Customer Name *</label>
                      <input value={editLead.name} onChange={e => setL('name', e.target.value)}
                        className="w-full border border-blue-200 bg-white rounded-lg px-2 py-1 text-xs focus:outline-none focus:border-blue-400 mt-0.5" />
                    </div>
                    <div>
                      <label className="text-[9px] font-bold text-blue-600 uppercase tracking-wide">Mobile No *</label>
                      <input value={editLead.phone} onChange={e => setL('phone', e.target.value)}
                        className="w-full border border-blue-200 bg-white rounded-lg px-2 py-1 text-xs focus:outline-none focus:border-blue-400 mt-0.5" />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[9px] font-bold text-blue-600 uppercase tracking-wide">City *</label>
                      <select value={editLead.city} onChange={e => setL('city', e.target.value)}
                        className="w-full border border-blue-200 bg-white rounded-lg px-2 py-1 text-xs focus:outline-none focus:border-blue-400 mt-0.5">
                        <option value="">Select city</option>
                        {CITIES.map(c => <option key={c} value={c}>{c}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="text-[9px] font-bold text-blue-600 uppercase tracking-wide">Party Date *</label>
                      <input type="date" value={editLead.date} onChange={e => setL('date', e.target.value)}
                        className="w-full border border-blue-200 bg-white rounded-lg px-2 py-1 text-xs focus:outline-none focus:border-blue-400 mt-0.5" />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[9px] font-bold text-blue-600 uppercase tracking-wide">Party Time *</label>
                      <select value={editLead.timeslot} onChange={e => setL('timeslot', e.target.value)}
                        className="w-full border border-blue-200 bg-white rounded-lg px-2 py-1 text-xs focus:outline-none focus:border-blue-400 mt-0.5">
                        <option value="">Select time</option>
                        {TIME_SLOTS_BOOKING.map(t => <option key={t} value={t}>{t}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="text-[9px] font-bold text-blue-600 uppercase tracking-wide">Venue Type *</label>
                      <select value={editLead.venue} onChange={e => setL('venue', e.target.value)}
                        className="w-full border border-blue-200 bg-white rounded-lg px-2 py-1 text-xs focus:outline-none focus:border-blue-400 mt-0.5">
                        <option value="">Select venue</option>
                        {VENUE_TYPES.map(v => <option key={v} value={v}>{v}</option>)}
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="text-[9px] font-bold text-blue-600 uppercase tracking-wide">Occasion</label>
                    <input value={editLead.product} onChange={e => setL('product', e.target.value)}
                      placeholder="e.g. Birthday, Anniversary…"
                      className="w-full border border-blue-200 bg-white rounded-lg px-2 py-1 text-xs focus:outline-none focus:border-blue-400 mt-0.5" />
                  </div>
                  <div>
                    <label className="text-[9px] font-bold text-blue-600 uppercase tracking-wide">Notes</label>
                    <textarea value={editLead.notes} onChange={e => setL('notes', e.target.value)} rows={2}
                      className="w-full border border-blue-200 bg-white rounded-lg px-2 py-1 text-xs focus:outline-none focus:border-blue-400 mt-0.5 resize-none" />
                  </div>
                </div>
              </div>

              {/* Items table */}
              <div className="flex-1 overflow-y-auto min-h-0">
                {items.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-full text-gray-300 py-8">
                    <p className="text-5xl mb-3">🛒</p>
                    <p className="font-semibold text-gray-400 text-sm">No products added yet</p>
                    <p className="text-xs text-gray-300 mt-1">Click products on the left to add</p>
                  </div>
                ) : (
                  <table className="w-full text-xs border-collapse">
                    <thead className="sticky top-0">
                      <tr className="bg-gray-100 text-gray-500 font-semibold uppercase text-[10px] tracking-wide">
                        <th className="px-2 py-2 text-left">Product</th>
                        <th className="px-1 py-2 text-center w-12">Qty</th>
                        <th className="px-1 py-2 text-right w-16">Price</th>
                        <th className="px-1 py-2 text-right w-16">V-Price</th>
                        <th className="px-1 py-2 text-right w-14">Total</th>
                        <th className="px-1 py-2 w-5"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map(item => (
                        <tr key={item.product.id} className="border-b border-gray-100 hover:bg-gray-50">
                          <td className="px-2 py-1.5">
                            <p className="font-semibold text-gray-800 leading-tight text-[11px]">{item.product.name}</p>
                            <p className="text-[9px] text-gray-400">{item.product.id}</p>
                          </td>
                          <td className="px-1 py-1.5 text-center">
                            <input type="number" min={1} value={item.qty}
                              onChange={e => updateQty(item.product.id, parseInt(e.target.value) || 1)}
                              className="w-10 text-center border border-gray-200 rounded px-1 py-0.5 text-[11px] focus:outline-none focus:border-orange-400" />
                          </td>
                          <td className="px-1 py-1.5 text-right">
                            <input type="number" min={0} value={item.customPrice}
                              onChange={e => updatePrice(item.product.id, parseFloat(e.target.value) || 0)}
                              className="w-16 text-right border border-gray-200 rounded px-1 py-0.5 text-[11px] focus:outline-none focus:border-orange-400" />
                          </td>
                          <td className="px-1 py-1.5 text-right">
                            <input type="number" min={0} value={item.vendorPrice}
                              onChange={e => updateVendor(item.product.id, parseFloat(e.target.value) || 0)}
                              className="w-16 text-right border border-gray-200 rounded px-1 py-0.5 text-[11px] focus:outline-none focus:border-orange-400 text-gray-400" />
                          </td>
                          <td className="px-1 py-1.5 text-right font-bold text-gray-700 text-[11px]">
                            {formatINR(item.customPrice * item.qty)}
                          </td>
                          <td className="px-1 py-1.5">
                            <button onClick={() => removeItem(item.product.id)}
                              className="w-4 h-4 flex items-center justify-center rounded-full bg-red-100 hover:bg-red-200 text-red-500 font-bold text-[9px]">✕</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="bg-gray-50">
                        <td colSpan={4} className="px-2 py-1.5 text-right text-[10px] text-gray-500 font-semibold">V-Total:</td>
                        <td className="px-1 py-1.5 text-right text-[10px] text-gray-500 font-bold">{formatINR(vendorTotal)}</td>
                        <td />
                      </tr>
                      <tr className="bg-gray-50">
                        <td colSpan={4} className="px-2 py-1 text-right text-[10px] text-gray-500 font-semibold">Subtotal:</td>
                        <td className="px-1 py-1 text-right text-xs font-bold text-gray-700">{formatINR(subtotal)}</td>
                        <td />
                      </tr>
                    </tfoot>
                  </table>
                )}
              </div>

              {/* Footer — discount, advance, totals, book button */}
              <div className="border-t border-gray-200 p-3 space-y-2 flex-shrink-0 bg-white">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[9px] font-bold text-gray-500 uppercase tracking-wide">Discount (₹)</label>
                    <input type="number" min={0} value={discount} onChange={e => setDiscount(e.target.value)}
                      placeholder="0" className="w-full border border-gray-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:border-orange-400 mt-0.5" />
                  </div>
                  <div>
                    <label className="text-[9px] font-bold text-gray-500 uppercase tracking-wide">Advance (₹)</label>
                    <input type="number" min={0} value={advance} onChange={e => setAdvance(e.target.value)}
                      placeholder="0" className="w-full border border-gray-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:border-orange-400 mt-0.5" />
                  </div>
                </div>

                <div className="bg-gray-50 rounded-xl px-3 py-2 space-y-1 text-xs">
                  <div className="flex justify-between text-gray-500">
                    <span>Subtotal</span><span className="font-semibold">{formatINR(subtotal)}</span>
                  </div>
                  {discountNum > 0 && (
                    <div className="flex justify-between text-red-600">
                      <span>Discount</span><span className="font-semibold">− {formatINR(discountNum)}</span>
                    </div>
                  )}
                  <div className="flex justify-between font-bold text-gray-800 border-t border-gray-200 pt-1">
                    <span>Total</span><span className="text-sm">{formatINR(total)}</span>
                  </div>
                  {advanceNum > 0 && (
                    <div className="flex justify-between text-green-600">
                      <span>Advance</span><span className="font-semibold">− {formatINR(advanceNum)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-orange-600 font-bold">
                    <span>Balance</span><span>{formatINR(balance)}</span>
                  </div>
                  <div className="flex justify-between text-purple-600 text-[10px] border-t border-gray-200 pt-1">
                    <span>Margin ({total > 0 ? Math.round((profit / total) * 100) : 0}%)</span>
                    <span className="font-bold">{formatINR(profit)}</span>
                  </div>
                </div>

                {step === 'build' && (
                  <button onClick={() => { if (items.length > 0) setStep('confirm'); }}
                    disabled={items.length === 0}
                    className="w-full bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white font-bold py-3 rounded-2xl transition text-sm flex items-center justify-center gap-2">
                    📋 Review & Book
                  </button>
                )}

                {step === 'confirm' && (
                  <div className="space-y-2">
                    <div className="bg-green-50 border-2 border-green-300 rounded-xl p-3 text-center space-y-1">
                      <p className="text-sm font-bold text-green-800">✅ Confirm Booking</p>
                      <p className="text-xs text-green-700">This will mark lead as <b>Booked</b> and generate invoice</p>
                      <div className="flex justify-center gap-6 mt-2 text-xs font-bold">
                        <span className="text-gray-700">Total: <span className="text-green-700">{formatINR(total)}</span></span>
                        <span className="text-gray-700">Profit: <span className="text-purple-700">{formatINR(profit)}</span></span>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button onClick={() => setStep('build')}
                        className="flex-1 border-2 border-gray-200 text-gray-600 font-bold py-2.5 rounded-xl transition text-sm hover:bg-gray-50">
                        ← Edit
                      </button>
                      <button onClick={handleConfirmBook} disabled={booking}
                        className="flex-1 bg-green-600 hover:bg-green-700 disabled:opacity-60 text-white font-bold py-2.5 rounded-xl transition text-sm flex items-center justify-center gap-2">
                        {booking ? '⏳ Booking…' : '🎉 Confirm & Generate Invoice'}
                      </button>
                    </div>
                  </div>
                )}

                {step === 'booked' && (
                  <div className="space-y-2">
                    <div className="bg-green-100 border-2 border-green-400 rounded-xl p-4 text-center">
                      <p className="text-2xl mb-1">🎉</p>
                      <p className="font-bold text-green-800 text-sm">Booking Confirmed!</p>
                      <p className="text-xs text-green-700 mt-1">Lead moved to <b>Booked</b> · Invoice sent to new tab</p>
                    </div>
                    <div className="flex gap-2">
                      <button onClick={printInvoiceHtml}
                        className="flex-1 border-2 border-orange-200 text-orange-600 font-bold py-2.5 rounded-xl hover:bg-orange-50 text-sm">
                        🖨️ Reprint Invoice
                      </button>
                      <button onClick={onClose}
                        className="flex-1 bg-gray-800 hover:bg-gray-900 text-white font-bold py-2.5 rounded-xl text-sm">
                        Close
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Custom product modal layered on top */}
      {showCustomModal && (
        <CustomProductModal
          onAdd={addProduct}
          onClose={() => setShowCustomModal(false)}
        />
      )}
    </>
  );
}

// ── Create Lead Modal ─────────────────────────────────────────────────────────
function CreateLeadModal({ agents, onClose, onCreated }: {
  agents: string[];
  onClose: () => void;
  onCreated: () => void;
}) {
  const [form, setForm] = useState({
    name: '', phone: '', product: '', city: '', date: '', timeslot: '',
    venue: '', notes: '', source: 'whatsapp', assignee: '',
    amount: '', vendorAmount: '',
  });
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  const f = (k: string, v: string) => setForm(p => ({ ...p, [k]: v }));

  const handleSave = async () => {
    if (!form.name.trim()) { setErr('Name is required'); return; }
    if (!form.phone.trim()) { setErr('Phone is required'); return; }
    setSaving(true);
    setErr('');
    await createLeadInSheet(LEADS_URL, {
      name: form.name,
      phone: form.phone.replace(/\D/g, '').slice(-10),
      product: form.product,
      city: form.city,
      date: form.date,
      timeslot: form.timeslot,
      venue: form.venue,
      notes: form.notes,
      source: form.source,
      assignee: form.assignee,
      status: 'initiations',
      amount: form.amount,
      vendorAmount: form.vendorAmount,
    });
    setSaving(false);
    onCreated();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center sm:p-4" onClick={onClose}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
      <div className="relative bg-white rounded-t-3xl sm:rounded-2xl w-full sm:max-w-lg shadow-2xl max-h-[92vh] overflow-y-auto"
        onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="sticky top-0 bg-white rounded-t-2xl px-5 py-4 border-b border-gray-100 flex items-center justify-between z-10">
          <div>
            <h2 className="font-bold text-gray-800 text-lg">➕ Create New Lead</h2>
            <p className="text-xs text-gray-400">Add a lead manually to CRM</p>
          </div>
          <button onClick={onClose} className="w-9 h-9 flex items-center justify-center rounded-full bg-gray-100 hover:bg-gray-200 text-lg">✕</button>
        </div>

        <div className="px-5 py-4 space-y-3.5 pb-8">
          {err && <div className="bg-red-50 text-red-600 text-sm font-semibold px-4 py-2 rounded-xl border border-red-100">{err}</div>}

          {/* Customer */}
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <label className="block text-xs font-semibold text-gray-600 mb-1.5">Customer Name <span className="text-red-400">*</span></label>
              <input value={form.name} onChange={e => f('name', e.target.value)} placeholder="Full name"
                className="w-full border-2 border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-orange-400" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1.5">Phone <span className="text-red-400">*</span></label>
              <input value={form.phone} onChange={e => f('phone', e.target.value)} placeholder="10-digit mobile"
                type="tel" className="w-full border-2 border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-orange-400" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1.5">City</label>
              <select value={form.city} onChange={e => f('city', e.target.value)}
                className="w-full border-2 border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-orange-400 bg-white">
                <option value="">Select city</option>
                {CITIES.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
          </div>

          {/* Package + Date */}
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1.5">Package / Product</label>
            <input value={form.product} onChange={e => f('product', e.target.value)} placeholder="e.g. Birthday Decoration"
              className="w-full border-2 border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-orange-400" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1.5">Event Date</label>
              <input type="date" value={form.date} onChange={e => f('date', e.target.value)}
                className="w-full border-2 border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-orange-400" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1.5">Time Slot</label>
              <select value={form.timeslot} onChange={e => f('timeslot', e.target.value)}
                className="w-full border-2 border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-orange-400 bg-white">
                <option value="">Pick time</option>
                {TIME_SLOTS.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
          </div>

          {/* Venue */}
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1.5">Venue / Area</label>
            <input value={form.venue} onChange={e => f('venue', e.target.value)} placeholder="e.g. Sector 18, Noida"
              className="w-full border-2 border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-orange-400" />
          </div>

          {/* Amount fields */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1.5">💰 Total Amount (₹)</label>
              <input type="number" value={form.amount} onChange={e => f('amount', e.target.value)} placeholder="e.g. 3500"
                className="w-full border-2 border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-orange-400" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1.5">🏭 Vendor Amount (₹)</label>
              <input type="number" value={form.vendorAmount} onChange={e => f('vendorAmount', e.target.value)} placeholder="e.g. 2000"
                className="w-full border-2 border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-orange-400" />
            </div>
          </div>
          {form.amount && form.vendorAmount && (
            <div className="bg-green-50 border border-green-100 rounded-xl px-4 py-2 text-sm font-bold text-green-700">
              💚 Profit: ₹{(Number(form.amount) - Number(form.vendorAmount)).toLocaleString('en-IN')}
            </div>
          )}

          {/* Source + Assign */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1.5">Lead Source</label>
              <select value={form.source} onChange={e => f('source', e.target.value)}
                className="w-full border-2 border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-orange-400 bg-white">
                <option value="whatsapp">💬 WhatsApp</option>
                <option value="google">🔍 Google Ads</option>
                <option value="direct">🌐 Direct / Walk-in</option>
                <option value="social">📱 Social Media</option>
                <option value="referral">🤝 Referral</option>
                <option value="other">📌 Other</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1.5">Assign To</label>
              <select value={form.assignee} onChange={e => f('assignee', e.target.value)}
                className="w-full border-2 border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-orange-400 bg-white">
                <option value="">— Agent —</option>
                {agents.map(a => <option key={a} value={a}>{a}</option>)}
              </select>
            </div>
          </div>

          {/* Notes */}
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1.5">Customer Notes</label>
            <textarea value={form.notes} onChange={e => f('notes', e.target.value)} placeholder="Any details from the customer…" rows={2}
              className="w-full border-2 border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-orange-400 resize-none" />
          </div>

          <button onClick={handleSave} disabled={saving}
            className="w-full bg-orange-500 hover:bg-orange-600 disabled:opacity-60 text-white font-bold py-3.5 rounded-2xl transition text-sm">
            {saving ? '⏳ Saving…' : '✅ Create Lead'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── PIN gate ──────────────────────────────────────────────────────────────────
export default function LeadsWrapper() {
  const [authed, setAuthed] = useState(() => {
    try { return sessionStorage.getItem('12he_crm_auth') === '1'; } catch { return false; }
  });
  const [pin, setPin] = useState('');
  const [err, setErr] = useState(false);

  function doAuth() {
    if (pin === ADMIN_PIN) {
      try { sessionStorage.setItem('12he_crm_auth', '1'); } catch { /**/ }
      setAuthed(true);
    } else {
      setErr(true);
    }
  }

  if (!authed) return (
    <div className="min-h-screen bg-gray-900 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl p-8 w-full max-w-sm shadow-2xl text-center">
        <div className="text-5xl mb-3">🔐</div>
        <h1 className="text-xl font-bold mb-1 text-gray-800">Leads CRM</h1>
        <p className="text-sm text-gray-400 mb-6">12th Hour Events</p>
        <input type="password" placeholder="Enter PIN" value={pin}
          onChange={e => { setPin(e.target.value); setErr(false); }}
          onKeyDown={e => { if (e.key === 'Enter') doAuth(); }}
          className="w-full border-2 border-gray-200 rounded-xl px-4 py-3 text-center text-xl tracking-widest mb-3 focus:outline-none focus:border-orange-400" />
        {err && <p className="text-red-500 text-sm mb-2">Wrong PIN</p>}
        <button onClick={doAuth}
          className="w-full bg-orange-500 hover:bg-orange-600 text-white font-bold py-3 rounded-xl transition">Enter →</button>
      </div>
    </div>
  );
  return <LeadsCRM />;
}

// ── Cancel reason modal ───────────────────────────────────────────────────────
function CancelModal({ onSelect, onClose }: { onSelect: (r: string) => void; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4" onClick={onClose}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6" onClick={e => e.stopPropagation()}>
        <h2 className="font-bold text-gray-800 text-lg mb-1">Reason for Cancellation</h2>
        <p className="text-sm text-gray-400 mb-4">Select the reason this lead is cancelled</p>
        <div className="space-y-2">
          {CANCEL_REASONS.map(r => (
            <button key={r} onClick={() => onSelect(r)}
              className="w-full text-left px-4 py-3 rounded-xl border-2 border-gray-100 hover:border-red-300 hover:bg-red-50 font-semibold text-gray-700 transition">
              {r}
            </button>
          ))}
        </div>
        <button onClick={onClose} className="mt-4 w-full text-sm text-gray-400 hover:text-gray-600 py-2">Cancel</button>
      </div>
    </div>
  );
}

// ── Source Badge ──────────────────────────────────────────────────────────────
function SourceBadge({ source, utmCampaign }: { source: string; utmCampaign?: string }) {
  const srcType = parseSource(source);
  const meta = SOURCE_META[srcType];
  return (
    <div>
      <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full"
        style={{ background: meta.badge, color: meta.text }}>
        {meta.emoji} {meta.label}
      </span>
      {utmCampaign && (
        <p className="text-[9px] mt-0.5 font-mono text-blue-600 truncate max-w-[130px]" title={utmCampaign}>
          📢 {utmCampaign}
        </p>
      )}
    </div>
  );
}

// ── Main CRM ──────────────────────────────────────────────────────────────────
function LeadsCRM() {
  const [leads, setLeads]           = useState<Lead[]>([]);
  const [loading, setLoading]       = useState(true);
  const [error, setError]           = useState('');
  const [savingRow, setSavingRow]   = useState<number | null>(null);
  const [selected, setSelected]     = useState<Lead | null>(null);
  const [agents, setAgents]         = useState<string[]>(DEFAULT_AGENTS);
  const [page, setPage]             = useState<'crm' | 'team'>('crm');
  const [showCreate, setShowCreate] = useState(false);
  const [bookingLead, setBookingLead] = useState<Lead | null>(null);

  // Cancel modal state
  const [cancelTarget, setCancelTarget] = useState<Lead | null>(null);

  // Filters — persisted in sessionStorage so they survive refresh
  const ss = (k: string, def: string) => { try { return sessionStorage.getItem('12he_leads_' + k) ?? def; } catch { return def; } };
  const [filterStatus,     setFilterStatus]     = useState(() => ss('status', 'initiations'));
  const [filterAgent,      setFilterAgent]       = useState(() => ss('agent', 'all'));
  const [filterSource,     setFilterSource]      = useState<'all' | SourceType>(() => ss('source', 'all') as 'all' | SourceType);
  const [filterFollowFrom, setFilterFollowFrom] = useState(() => ss('followFrom', ''));
  const [filterFollowTo,   setFilterFollowTo]   = useState(() => ss('followTo', ''));
  const [searchMobile,     setSearchMobile]     = useState(() => ss('mobile', ''));
  const [pageSize,         setPageSize]         = useState(() => Number(ss('pageSize', '25')));
  const [tableSearch,      setTableSearch]      = useState('');

  // Persist filter changes
  const setFS = (v: string) => { setFilterStatus(v);     try { sessionStorage.setItem('12he_leads_status',     v); } catch {} };
  const setFA = (v: string) => { setFilterAgent(v);      try { sessionStorage.setItem('12he_leads_agent',      v); } catch {} };
  const setFSrc = (v: 'all' | SourceType) => { setFilterSource(v); try { sessionStorage.setItem('12he_leads_source', v); } catch {} };
  const setFFFrom = (v: string) => { setFilterFollowFrom(v); try { sessionStorage.setItem('12he_leads_followFrom', v); } catch {} };
  const setFFTo   = (v: string) => { setFilterFollowTo(v);   try { sessionStorage.setItem('12he_leads_followTo',   v); } catch {} };
  const setSM = (v: string) => { setSearchMobile(v);     try { sessionStorage.setItem('12he_leads_mobile',     v); } catch {} };
  const setPS = (v: number) => { setPageSize(v);         try { sessionStorage.setItem('12he_leads_pageSize',   String(v)); } catch {} };

  const knownRowsRef = useRef<Set<number> | null>(null);
  const [newRowIds, setNewRowIds] = useState<Set<number>>(new Set());

  useEffect(() => { setAgents(getAgents()); }, []);

  const loadLeads = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      const raw = await getLeadsFromSheet(LEADS_URL);
      // Enrich leads: if GAS doesn't return financial fields, fall back to crmNotes JSON
      const data = raw.map(l => {
        // Try to parse crmNotes as booking JSON to fill in any missing financial fields
        // Always do this — GAS may return amount/profit but not advance if that column is missing
        if (l.crmNotes) {
          try {
            const parsed = JSON.parse(l.crmNotes);
            if (parsed && parsed.booked) {
              // crmNotes is always the most recent save — use it as source of truth
              return {
                ...l,
                amount:       parsed.amount       ? String(parsed.amount)       : (l.amount       || ''),
                vendorAmount: parsed.vendorAmount ? String(parsed.vendorAmount) : (l.vendorAmount  || ''),
                profit:       parsed.profit       ? String(parsed.profit)       : (l.profit        || ''),
                advance:      parsed.advance      ? String(parsed.advance)      : (l.advance       || ''),
              };
            }
          } catch { /* not JSON, leave as-is */ }
        }
        return l;
      });
      if (knownRowsRef.current === null) {
        knownRowsRef.current = new Set(data.map(l => l.row));
        setNewRowIds(new Set());
      } else {
        const fresh = new Set<number>();
        data.forEach(l => { if (!knownRowsRef.current!.has(l.row)) fresh.add(l.row); });
        knownRowsRef.current = new Set(data.map(l => l.row));
        if (fresh.size > 0) setNewRowIds(fresh);
      }
      setLeads(data);
    } catch { if (!silent) setError('Could not load leads.'); }
    if (!silent) setLoading(false);
  }, []);

  useEffect(() => { loadLeads(); }, [loadLeads]);
  useEffect(() => {
    // Every open CRM tab reads the whole sheet each time: poll less, and only while the tab is on screen,
    // so the lead sheet stays free to save new website leads quickly.
    const tick = () => { if (document.visibilityState === 'visible') loadLeads(true); };
    const id = setInterval(tick, 20000);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', tick); };
  }, [loadLeads]);

  const updateLead = useCallback(async (lead: Lead, field: keyof Lead, value: string) => {
    setSavingRow(lead.row);
    setLeads(prev => prev.map(l => l.row === lead.row ? { ...l, [field]: value } : l));
    if (selected?.row === lead.row) setSelected(prev => prev ? { ...prev, [field]: value } : prev);
    await updateLeadInSheet(LEADS_URL, lead.row, field, value);
    setSavingRow(null);
  }, [selected]);

  // Status change — intercept cancelled to show reason modal
  const handleStatusChange = useCallback((lead: Lead, newStatus: string) => {
    if (newStatus === 'cancelled') {
      setCancelTarget(lead);
    } else {
      updateLead(lead, 'status', newStatus);
    }
  }, [updateLead]);

  const handleCancelConfirm = useCallback((reason: string) => {
    if (!cancelTarget) return;
    updateLead(cancelTarget, 'status', 'cancelled');
    updateLead(cancelTarget, 'cancelReason' as keyof Lead, reason);
    setCancelTarget(null);
  }, [cancelTarget, updateLead]);

  // Normalise status key for comparison
  const normStatus = (s: string) => {
    const v = (s || '').toLowerCase().replace(/[^a-z]/g, '');
    if (!v || v === 'new') return 'initiations'; // "New" from sheet = Initiations
    return v;
  };

  // Source-level counts for the filter bar
  const sourceCounts: Record<string, number> = { all: leads.length };
  leads.forEach(l => {
    const src = parseSource(l.source);
    sourceCounts[src] = (sourceCounts[src] || 0) + 1;
  });

  // Filtered + sorted leads
  const filtered = leads.filter(l => {
    const st = normStatus(l.status);
    if (filterStatus !== 'all' && st !== filterStatus) return false;
    if (filterAgent !== 'all' && (l.assignee || '') !== filterAgent) return false;
    if (filterSource !== 'all' && parseSource(l.source) !== filterSource) return false;
    if (searchMobile && !l.phone.replace(/\D/g, '').includes(searchMobile.replace(/\D/g, ''))) return false;
    // Follow-up date filter
    if (filterFollowFrom || filterFollowTo) {
      if (!l.followup) return false;
      const fd = new Date(l.followup).getTime();
      if (filterFollowFrom && fd < new Date(filterFollowFrom).getTime()) return false;
      if (filterFollowTo && fd > new Date(filterFollowTo + 'T23:59:59').getTime()) return false;
    }
    if (tableSearch) {
      const q = tableSearch.toLowerCase();
      return l.name?.toLowerCase().includes(q) || l.phone?.includes(q) ||
        l.product?.toLowerCase().includes(q) || l.city?.toLowerCase().includes(q) ||
        l.utm_campaign?.toLowerCase().includes(q);
    }
    return true;
  }).sort((a, b) => {
    const ta = new Date(cleanTs(a.timestamp || '')).getTime() || 0;
    const tb = new Date(cleanTs(b.timestamp || '')).getTime() || 0;
    return tb - ta;
  });

  const paged = filtered.slice(0, pageSize);
  const newCount = newRowIds.size;

  // Soft-capture stats
  const softCaptureTotal = leads.filter(l => parseSource(l.source) === 'soft-capture').length;
  const googleTotal = leads.filter(l => parseSource(l.source) === 'google').length;

  if (page === 'team') return (
    <TeamSettings agents={agents}
      onSave={a => { saveAgents(a); setAgents(a); setPage('crm'); }}
      onBack={() => setPage('crm')} />
  );

  return (
    <div className="min-h-screen bg-gray-100">
      {/* Top navbar */}
      <div className="bg-gray-900 text-white px-4 py-3 sticky top-0 z-20">
        <div className="max-w-screen-2xl mx-auto flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            <span className="font-bold text-orange-400 text-lg">12HE</span>
            <span className="text-gray-400 text-sm">CRM</span>
            {newCount > 0 && (
              <span className="animate-pulse bg-orange-500 text-white text-xs font-bold px-3 py-1 rounded-full">
                🔔 {newCount} new
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 text-sm flex-wrap">
            <button onClick={() => setShowCreate(true)}
              className="px-3 py-1.5 rounded-lg bg-green-600 hover:bg-green-700 transition font-bold flex items-center gap-1">
              ➕ Create Lead
            </button>
            <button onClick={() => loadLeads(false)}
              className="px-3 py-1.5 rounded-lg bg-gray-700 hover:bg-gray-600 transition font-medium">
              🔄 Refresh
            </button>
            <button onClick={() => setPage('team')}
              className="px-3 py-1.5 rounded-lg bg-gray-700 hover:bg-gray-600 transition font-medium">
              👥 Team
            </button>
            <a href="/admin/closure"
              className="px-3 py-1.5 rounded-lg bg-green-600 hover:bg-green-700 transition font-bold">
              📊 Closure
            </a>
            <a href="/admin/dashboard"
              className="px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 transition font-bold">
              📈 Dashboard
            </a>
            <a href="/admin/analytics"
              className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 transition font-bold">
              📊 Analytics
            </a>
            <a href="/admin"
              className="px-3 py-1.5 rounded-lg bg-orange-500 hover:bg-orange-600 transition font-bold">
              ⚙️ Admin
            </a>
          </div>
        </div>
      </div>

      {/* Page title bar with quick stats */}
      <div className="bg-white border-b border-gray-200 px-4 py-2">
        <div className="max-w-screen-2xl mx-auto flex items-center justify-between flex-wrap gap-2">
          <h1 className="font-bold text-gray-700 text-sm uppercase tracking-wide">📋 Leads</h1>
          <div className="flex items-center gap-3 text-xs">
            <span className="font-semibold text-gray-600">Total: <span className="text-gray-900">{leads.length}</span></span>
            <span className="font-semibold text-blue-600">🔍 Google: {googleTotal}</span>
            <span className="font-semibold text-amber-700">👆 Soft: {softCaptureTotal}</span>
          </div>
        </div>
      </div>

      <div className="max-w-screen-2xl mx-auto px-4 py-4 space-y-4">

        {/* Filter card */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4">
          <div className="flex flex-wrap gap-3 items-end">

            {/* Status */}
            <div className="flex flex-col gap-1 min-w-[180px]">
              <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Status</label>
              <select value={filterStatus} onChange={e => setFS(e.target.value)}
                className="border border-gray-300 rounded-lg px-3 py-2 text-sm font-medium outline-none focus:border-orange-400 bg-white">
                <option value="all">— All Statuses —</option>
                <option value="initiations">Initiations</option>
                <option value="followups">Follow Ups</option>
                <option value="booked">✅ Booked</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>

            {/* Source filter */}
            <div className="flex flex-col gap-1 min-w-[200px]">
              <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Lead Source</label>
              <select value={filterSource} onChange={e => setFSrc(e.target.value as 'all' | SourceType)}
                className="border border-gray-300 rounded-lg px-3 py-2 text-sm font-medium outline-none focus:border-orange-400 bg-white">
                <option value="all">— All Sources ({leads.length})</option>
                <option value="google">🔍 Google Ads ({sourceCounts['google'] || 0})</option>
                <option value="whatsapp">💬 WhatsApp ({sourceCounts['whatsapp'] || 0})</option>
                <option value="soft-capture">👆 Soft Capture ({sourceCounts['soft-capture'] || 0})</option>
                <option value="direct">🌐 Direct / Website ({sourceCounts['direct'] || 0})</option>
                <option value="social">📱 Social ({sourceCounts['social'] || 0})</option>
                <option value="other">📌 Other ({sourceCounts['other'] || 0})</option>
              </select>
            </div>

            {/* Follow-up date range */}
            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Follow-Up From</label>
              <input type="date" value={filterFollowFrom} onChange={e => setFFFrom(e.target.value)}
                className="border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none focus:border-orange-400" />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Follow-Up To</label>
              <input type="date" value={filterFollowTo} onChange={e => setFFTo(e.target.value)}
                className="border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none focus:border-orange-400" />
            </div>

            {/* Agent */}
            <div className="flex flex-col gap-1 min-w-[180px]">
              <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Agent</label>
              <select value={filterAgent} onChange={e => setFA(e.target.value)}
                className="border border-gray-300 rounded-lg px-3 py-2 text-sm font-medium outline-none focus:border-orange-400 bg-white">
                <option value="all">— All Agents —</option>
                {agents.map(a => <option key={a} value={a}>{a}</option>)}
              </select>
            </div>

            {/* Search by mobile */}
            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Mobile</label>
              <input type="tel" placeholder="Search mobile…" value={searchMobile}
                onChange={e => setSM(e.target.value)}
                className="border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none focus:border-orange-400 w-40" />
            </div>

            {/* Clear */}
            {(filterStatus !== 'initiations' || filterAgent !== 'all' || filterSource !== 'all' || filterFollowFrom || filterFollowTo || searchMobile) && (
              <button onClick={() => { setFS('initiations'); setFA('all'); setFSrc('all'); setFFFrom(''); setFFTo(''); setSM(''); }}
                className="text-xs text-red-500 border border-red-200 px-3 py-2 rounded-lg hover:bg-red-50 transition mt-auto font-medium">
                ✕ Clear Filters
              </button>
            )}
          </div>
        </div>

        {/* Soft-capture notice (when visible) */}
        {filterSource === 'soft-capture' && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-start gap-2">
            <span className="text-lg">👆</span>
            <div>
              <p className="text-sm font-bold text-amber-800">Soft Capture Leads</p>
              <p className="text-xs text-amber-700 mt-0.5">
                These customers typed a valid phone number in the booking form but didn't submit. They showed intent — call or WhatsApp them directly to convert.
              </p>
            </div>
          </div>
        )}

        {/* Table card */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
          {/* Table toolbar */}
          <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between gap-3 flex-wrap bg-gray-50">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-gray-700">Show</span>
              <select value={pageSize} onChange={e => setPS(Number(e.target.value))}
                className="border border-gray-200 rounded-lg px-2 py-1 text-sm outline-none focus:border-orange-400 bg-white">
                {[10, 25, 50, 100].map(n => <option key={n} value={n}>{n}</option>)}
              </select>
              <span className="text-sm text-gray-500">entries</span>
              <span className="text-xs text-gray-400 ml-2">({filtered.length} total)</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-sm text-gray-500">Search:</span>
              <input value={tableSearch} onChange={e => setTableSearch(e.target.value)}
                placeholder="Name, city, product, campaign…"
                className="border border-gray-200 rounded-lg px-3 py-1.5 text-sm outline-none focus:border-orange-400 w-52" />
            </div>
          </div>

          {loading ? (
            <div className="flex flex-col items-center justify-center py-20 text-gray-400">
              <div className="w-8 h-8 border-2 border-orange-400 border-t-transparent rounded-full animate-spin mb-3" />
              <p className="text-sm">Loading leads…</p>
            </div>
          ) : error ? (
            <div className="text-center py-16">
              <p className="text-4xl mb-3">⚠️</p>
              <p className="text-red-500 font-semibold">{error}</p>
              <button onClick={() => loadLeads(false)} className="mt-3 text-sm text-orange-500 underline">Retry</button>
            </div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-16 text-gray-400">
              <p className="text-4xl mb-3">📭</p>
              <p className="font-semibold">No leads found</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="bg-gray-800 text-white text-xs font-semibold uppercase tracking-wide">
                    <th className="px-3 py-3 text-left whitespace-nowrap">ID</th>
                    <th className="px-3 py-3 text-left whitespace-nowrap">Category</th>
                    <th className="px-3 py-3 text-left whitespace-nowrap">Customer Details</th>
                    <th className="px-3 py-3 text-left whitespace-nowrap">Creation Date</th>
                    <th className="px-3 py-3 text-left whitespace-nowrap">Party Date</th>
                    <th className="px-3 py-3 text-left whitespace-nowrap">Location</th>
                    <th className="px-3 py-3 text-left whitespace-nowrap">Source</th>
                    <th className="px-3 py-3 text-left whitespace-nowrap">C Message</th>
                    <th className="px-3 py-3 text-left whitespace-nowrap">Status</th>
                    <th className="px-3 py-3 text-left whitespace-nowrap">Follow Up</th>
                    <th className="px-3 py-3 text-left whitespace-nowrap">Revenue / Profit</th>
                    <th className="px-3 py-3 text-left whitespace-nowrap">Comments</th>
                    <th className="px-3 py-3 text-left whitespace-nowrap">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {paged.map((lead) => {
                    const isNew = newRowIds.has(lead.row);
                    const st = normStatus(lead.status);
                    const meta = sMeta(st);
                    const mapLink = mapsUrl(lead.venue, lead.city);
                    const saving = savingRow === lead.row;
                    const srcType = parseSource(lead.source);
                    const isSoftCapture = srcType === 'soft-capture';

                    return (
                      <tr key={lead.row}
                        style={{ backgroundColor: isNew ? '#fff3cd' : meta.rowBg, color: meta.rowText }}
                        className="border-b border-white/60 hover:brightness-95 transition-all">

                        {/* ID */}
                        <td className="px-3 py-3 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-xs font-bold bg-white/70 px-2 py-0.5 rounded">
                              {leadId(lead.row)}
                            </span>
                            {isNew && <span className="text-[9px] font-bold bg-orange-500 text-white px-1.5 py-0.5 rounded-full">NEW</span>}
                          </div>
                        </td>

                        {/* Category */}
                        <td className="px-3 py-3">
                          {lead.product ? (
                            <span className="text-xs font-bold bg-white/70 px-2 py-1 rounded-lg border border-current/20 whitespace-nowrap">
                              {lead.product.length > 22 ? lead.product.slice(0, 20) + '…' : lead.product}
                            </span>
                          ) : <span className="opacity-40 text-xs">—</span>}
                        </td>

                        {/* Customer Details */}
                        <td className="px-3 py-3 min-w-[140px]">
                          <p className="font-bold text-sm">{lead.name || '—'}</p>
                          <a href={`tel:${lead.phone}`} className="text-xs font-mono opacity-80 hover:opacity-100 underline">{lead.phone}</a>
                          {isSoftCapture && (
                            <p className="text-[9px] mt-0.5 font-bold text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded-full inline-block">
                              👆 didn't submit form
                            </p>
                          )}
                        </td>

                        {/* Creation Date */}
                        <td className="px-3 py-3 whitespace-nowrap">
                          <p className="text-xs font-medium opacity-80">{fmtDate(lead.timestamp)}</p>
                        </td>

                        {/* Party Date */}
                        <td className="px-3 py-3 whitespace-nowrap">
                          <p className="text-xs font-medium opacity-80">{lead.date || '—'}</p>
                        </td>

                        {/* Location */}
                        <td className="px-3 py-3">
                          {mapLink ? (
                            <a href={mapLink} target="_blank" rel="noopener noreferrer"
                              className="text-xs font-semibold underline flex items-center gap-1">
                              📍 {lead.city || lead.venue || 'Map'}
                            </a>
                          ) : (
                            <span className="text-xs opacity-70">{lead.city || '—'}</span>
                          )}
                          {lead.venue && lead.city && (
                            <p className="text-[10px] opacity-60 truncate max-w-[110px] mt-0.5">{lead.venue}</p>
                          )}
                        </td>

                        {/* Source */}
                        <td className="px-3 py-3 min-w-[150px]">
                          <SourceBadge source={lead.source} utmCampaign={lead.utm_campaign} />
                        </td>

                        {/* C Message */}
                        <td className="px-3 py-3 max-w-[180px]">
                          {lead.notes ? (
                            <p className="text-xs opacity-80 line-clamp-3 whitespace-pre-wrap">{lead.notes}</p>
                          ) : <span className="opacity-30 text-xs">—</span>}
                        </td>

                        {/* Status */}
                        <td className="px-3 py-3 min-w-[150px]">
                          <select
                            value={st}
                            onChange={e => handleStatusChange(lead, e.target.value)}
                            disabled={saving}
                            className="text-xs font-bold px-2 py-1.5 rounded-lg border-0 outline-none cursor-pointer w-full"
                            style={{ background: meta.badge, color: meta.badgeText }}
                          >
                            <option value="initiations">Initiations</option>
                            <option value="followups">Follow Ups</option>
                            <option value="booked">✅ Booked</option>
                            <option value="cancelled">Cancelled</option>
                          </select>

                          {/* Cancel reason badge */}
                          {st === 'cancelled' && (lead as any).cancelReason && (
                            <span className="text-[10px] mt-1 inline-block bg-red-100 text-red-700 px-2 py-0.5 rounded-full font-semibold">
                              {(lead as any).cancelReason}
                            </span>
                          )}

                          <div className="text-[10px] mt-1 opacity-70">
                            Assigned To : <span className="font-bold">{lead.assignee || '—'}</span>
                          </div>
                          {(lead as any).passTo && (
                            <div className="text-[10px] opacity-70">
                              Pass To : <span className="font-bold">{(lead as any).passTo}</span>
                            </div>
                          )}
                        </td>

                        {/* Follow Up */}
                        <td className="px-3 py-3 min-w-[130px]">
                          <input type="date" value={lead.followup || ''}
                            onChange={e => updateLead(lead, 'followup', e.target.value)}
                            className="text-xs border-0 rounded-lg px-2 py-1.5 outline-none focus:ring-2 focus:ring-orange-400 bg-white/70 w-full font-medium" />
                        </td>

                        {/* Revenue / Profit — only meaningful for booked leads */}
                        <td className="px-3 py-3 min-w-[120px]">
                          {st === 'booked' && lead.amount ? (
                            <div className="space-y-1">
                              <div className="text-xs font-bold text-gray-800">
                                💰 ₹{Number(lead.amount).toLocaleString('en-IN')}
                              </div>
                              {lead.profit && (
                                <div className="text-xs font-bold text-green-700">
                                  💚 ₹{Number(lead.profit).toLocaleString('en-IN')}
                                  {lead.amount && Number(lead.amount) > 0 && (
                                    <span className="ml-1 text-[10px] text-gray-400">
                                      ({Math.round((Number(lead.profit) / Number(lead.amount)) * 100)}%)
                                    </span>
                                  )}
                                </div>
                              )}
                              {lead.advance && Number(lead.advance) > 0 && (
                                <div className="text-[10px] text-blue-600">
                                  Adv: ₹{Number(lead.advance).toLocaleString('en-IN')}
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs opacity-30">—</span>
                          )}
                        </td>

                        {/* Comments */}
                        <td className="px-3 py-3 min-w-[160px]">
                          <textarea
                            value={lead.crmNotes || ''}
                            onChange={e => setLeads(prev => prev.map(l => l.row === lead.row ? { ...l, crmNotes: e.target.value } : l))}
                            onBlur={e => updateLead(lead, 'crmNotes', e.target.value)}
                            placeholder="Add comment…"
                            rows={2}
                            className="w-full text-xs border border-black/10 rounded-lg px-2 py-1.5 outline-none focus:border-orange-400 resize-none bg-white/60"
                          />
                        </td>

                        {/* Action */}
                        <td className="px-3 py-3 min-w-[150px]">
                          <div className="space-y-1.5">
                            {/* Assign */}
                            <select value={lead.assignee || ''} onChange={e => updateLead(lead, 'assignee', e.target.value)}
                              disabled={saving}
                              className="w-full text-xs border border-black/10 rounded-lg px-2 py-1.5 outline-none focus:border-orange-400 bg-white/80 font-medium">
                              <option value="">Assign agent…</option>
                              {agents.map(a => <option key={a} value={a}>{a}</option>)}
                            </select>
                            {/* Pass To */}
                            <select value={(lead as any).passTo || ''} onChange={e => updateLead(lead, 'passTo' as keyof Lead, e.target.value)}
                              disabled={saving}
                              className="w-full text-xs border border-black/10 rounded-lg px-2 py-1.5 outline-none focus:border-orange-400 bg-white/80 font-medium">
                              <option value="">Pass to…</option>
                              {agents.map(a => <option key={a} value={a}>{a}</option>)}
                            </select>
                            {/* Call + WhatsApp row */}
                            <div className="flex gap-1">
                              <a href={`tel:+91${lead.phone.replace(/\D/g, '').slice(-10)}`}
                                className="flex items-center justify-center gap-1 flex-1 text-xs font-bold bg-gray-700 hover:bg-gray-800 text-white py-1.5 rounded-lg transition">
                                📞 Call
                              </a>
                              <a href={`https://wa.me/91${lead.phone.replace(/\D/g, '').slice(-10)}?text=Hi ${encodeURIComponent(lead.name || '')}, this is regarding your decoration enquiry.`}
                                target="_blank" rel="noopener noreferrer"
                                className="flex items-center justify-center gap-1 flex-1 text-xs font-bold bg-green-600 hover:bg-green-700 text-white py-1.5 rounded-lg transition">
                                💬 WA
                              </a>
                            </div>
                            {/* View */}
                            <button onClick={() => setSelected(lead)}
                              className="w-full text-xs font-semibold border border-black/10 bg-white/70 hover:bg-white py-1.5 rounded-lg transition">
                              View Details
                            </button>
                            {/* Book Now */}
                            <button onClick={() => setBookingLead(lead)}
                              className="w-full text-xs font-bold bg-orange-500 hover:bg-orange-600 text-white py-1.5 rounded-lg transition">
                              📋 Book Now
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {!loading && filtered.length > 0 && (
            <div className="px-4 py-3 border-t border-gray-100 flex items-center justify-between bg-gray-50">
              <p className="text-xs text-gray-500">
                Showing 1 to {Math.min(pageSize, filtered.length)} of {filtered.length} entries
              </p>
              {filtered.length > pageSize && (
                <button onClick={() => setPageSize(p => p + 25)}
                  className="text-xs font-bold text-orange-500 border border-orange-200 px-4 py-1.5 rounded-full hover:bg-orange-50 transition">
                  Load more ↓
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Detail drawer */}
      {selected && (
        <LeadDetail lead={selected} agents={agents}
          saving={savingRow === selected.row}
          onUpdate={(f, v) => updateLead(selected, f, v)}
          onStatusChange={handleStatusChange}
          onClose={() => setSelected(null)}
          onBook={l => { setSelected(null); setBookingLead(l); }} />
      )}

      {/* Cancel reason modal */}
      {cancelTarget && (
        <CancelModal
          onSelect={handleCancelConfirm}
          onClose={() => setCancelTarget(null)} />
      )}

      {/* Create Lead modal */}
      {showCreate && (
        <CreateLeadModal
          agents={agents}
          onClose={() => setShowCreate(false)}
          onCreated={() => { loadLeads(false); }} />
      )}

      {/* Booking / Quotation modal */}
      {bookingLead && (
        <BookingModal
          lead={bookingLead}
          onClose={() => { setBookingLead(null); loadLeads(true); }}
          onBooked={async (totalAmount, vendorAmount, profit, advance) => {
            const l = bookingLead;
            // Update status to booked
            await updateLeadInSheet(LEADS_URL, l.row, 'status', 'booked');
            // Store financial data as crmNotes JSON prefix
            const bookingData = JSON.stringify({
              booked: true,
              amount: totalAmount,
              vendorAmount,
              profit,
              advance,
              bookedAt: new Date().toISOString(),
            });
            await updateLeadInSheet(LEADS_URL, l.row, 'amount', String(totalAmount));
            await updateLeadInSheet(LEADS_URL, l.row, 'vendorAmount', String(vendorAmount));
            await updateLeadInSheet(LEADS_URL, l.row, 'profit', String(profit));
            await updateLeadInSheet(LEADS_URL, l.row, 'advance', String(advance));
            // Update local state immediately — include all financial fields
            setLeads(prev => prev.map(lead => lead.row === l.row
              ? {
                  ...lead,
                  status: 'booked',
                  crmNotes: bookingData,
                  amount: String(totalAmount),
                  vendorAmount: String(vendorAmount),
                  profit: String(profit),
                  advance: String(advance),
                }
              : lead
            ));
          }}
        />
      )}
    </div>
  );
}

// ── Detail Drawer ─────────────────────────────────────────────────────────────
function fmtEventDate(raw: string): string {
  if (!raw) return '';
  // Handle ISO date (YYYY-MM-DD) from date input
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const [y, m, d] = raw.split('-').map(Number);
    const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    return `${d} ${months[m-1]} ${y}`;
  }
  // Handle raw GMT string from Google Sheets
  const cleaned = cleanTs(raw);
  if (!cleaned) return raw;
  const d = new Date(cleaned);
  if (isNaN(d.getTime())) return cleaned;
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
}

function fmtTimeslot(raw: string): string {
  if (!raw) return '';
  // Handle 1899 Excel epoch bug: 1899-12-30T10:38:50.000Z
  if (raw.startsWith('1899-12-30T') || raw.startsWith('1899-12-31T')) {
    const d = new Date(raw);
    if (!isNaN(d.getTime())) {
      let h = d.getUTCHours();
      const m = d.getUTCMinutes();
      const ampm = h >= 12 ? 'PM' : 'AM';
      h = h % 12 || 12;
      return `${h}:${m.toString().padStart(2,'0')} ${ampm}`;
    }
  }
  return raw;
}

function dateToInput(raw: string): string {
  if (!raw) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const cleaned = cleanTs(raw);
  const d = new Date(cleaned);
  if (isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth()+1).padStart(2,'0');
  const day = String(d.getDate()).padStart(2,'0');
  return `${y}-${m}-${day}`;
}

function LeadDetail({ lead, agents, saving, onUpdate, onStatusChange, onClose, onBook }: {
  lead: Lead; agents: string[]; saving: boolean;
  onUpdate: (f: keyof Lead, v: string) => void;
  onStatusChange: (lead: Lead, s: string) => void;
  onClose: () => void;
  onBook: (lead: Lead) => void;
}) {
  const _sv = (lead.status || '').toLowerCase().replace(/[^a-z]/g, '');
  const st = (!_sv || _sv === 'new') ? 'initiations' : _sv;
  const meta = sMeta(st);
  const mapLink = mapsUrl(lead.venue, lead.city);
  const srcType = parseSource(lead.source);
  const srcMeta = SOURCE_META[srcType];
  const isSoftCapture = srcType === 'soft-capture';

  // Local edit state
  const [editName, setEditName] = useState(lead.name || '');
  const [editPhone, setEditPhone] = useState(lead.phone || '');
  const [editCity, setEditCity] = useState(lead.city || '');
  const [editDate, setEditDate] = useState(dateToInput(lead.date || ''));
  const [editSlot, setEditSlot] = useState(() => {
    const raw = lead.timeslot || '';
    if (raw.startsWith('1899-12-30T') || raw.startsWith('1899-12-31T')) return '';
    return raw;
  });
  const [editComment, setEditComment] = useState(lead.crmNotes || '');
  const [commentSaved, setCommentSaved] = useState(false);

  // Keep local state in sync when a different lead is opened
  useEffect(() => {
    setEditName(lead.name || '');
    setEditPhone(lead.phone || '');
    setEditCity(lead.city || '');
    setEditDate(dateToInput(lead.date || ''));
    const raw = lead.timeslot || '';
    setEditSlot((raw.startsWith('1899-12-30T') || raw.startsWith('1899-12-31T')) ? '' : raw);
    setEditComment(lead.crmNotes || '');
    setCommentSaved(false);
  }, [lead.row]);

  function saveField(field: keyof Lead, value: string) {
    onUpdate(field, value);
  }

  return (
    <div className="fixed inset-0 z-[9999] flex" onClick={onClose}>
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" />
      <div className="relative ml-auto w-full max-w-md bg-white h-full overflow-y-auto shadow-2xl"
        onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="sticky top-0 bg-white border-b px-5 py-4 flex items-center justify-between z-10"
          style={{ borderColor: meta.badge + '40' }}>
          <div>
            <h2 className="font-bold text-gray-800">Lead #{leadId(lead.row)}</h2>
            <p className="text-xs text-gray-400">{fmtDate(lead.timestamp)}</p>
          </div>
          <span className="text-xs font-bold px-3 py-1 rounded-full text-white" style={{ background: meta.badge }}>
            {meta.label}
          </span>
          <button onClick={onClose} className="w-9 h-9 flex items-center justify-center rounded-full bg-gray-100 hover:bg-gray-200 text-lg ml-2">✕</button>
        </div>

        <div className="px-5 py-4 space-y-4">
          {/* Customer — editable */}
          <div className="rounded-xl p-4 border space-y-3" style={{ background: meta.rowBg, borderColor: meta.badge + '30' }}>
            <p className="text-xs font-semibold uppercase tracking-wide opacity-60">Customer</p>
            <div>
              <label className="text-[10px] font-semibold text-gray-500 uppercase">Name</label>
              <div className="flex gap-2 mt-0.5">
                <input
                  value={editName}
                  onChange={e => setEditName(e.target.value)}
                  onBlur={() => { if (editName !== lead.name) saveField('name', editName); }}
                  placeholder="Customer name"
                  className="flex-1 border border-gray-200 rounded-lg px-3 py-1.5 text-sm font-semibold outline-none focus:border-orange-400 bg-white"
                />
              </div>
            </div>
            <div>
              <label className="text-[10px] font-semibold text-gray-500 uppercase">Phone</label>
              <div className="flex gap-2 mt-0.5">
                <input
                  value={editPhone}
                  onChange={e => setEditPhone(e.target.value)}
                  onBlur={() => { if (editPhone !== lead.phone) saveField('phone', editPhone); }}
                  placeholder="Phone number"
                  className="flex-1 border border-gray-200 rounded-lg px-3 py-1.5 text-sm font-mono outline-none focus:border-orange-400 bg-white"
                />
                <a href={`tel:${editPhone}`} className="px-3 py-1.5 bg-gray-700 text-white text-xs rounded-lg flex items-center">📞</a>
              </div>
            </div>
            {isSoftCapture && (
              <div className="bg-amber-100 border border-amber-200 rounded-lg px-3 py-2">
                <p className="text-xs font-bold text-amber-800">👆 Soft Capture Lead</p>
                <p className="text-xs text-amber-700 mt-0.5">This customer typed their phone number but did not complete the booking form. High intent — reach out directly.</p>
              </div>
            )}
          </div>

          {/* Source & UTM */}
          <div className="bg-gray-50 rounded-xl p-3 border border-gray-100">
            <p className="text-[10px] font-semibold text-gray-400 uppercase mb-2">Lead Source</p>
            <div className="flex items-center gap-2 mb-2">
              <span className="text-xs font-bold px-2 py-1 rounded-full"
                style={{ background: srcMeta.badge, color: srcMeta.text }}>
                {srcMeta.emoji} {srcMeta.label}
              </span>
              {lead.source && lead.source !== srcMeta.label && (
                <span className="text-xs text-gray-500 font-mono">{lead.source}</span>
              )}
            </div>
            {/* UTM details — only show if any exist */}
            {(lead.utm_campaign || lead.utm_medium || lead.utm_source || lead.utm_term) && (
              <div className="bg-blue-50 rounded-lg p-2 space-y-1 mt-1">
                <p className="text-[10px] font-bold text-blue-700 mb-1">📡 Google Ads Attribution</p>
                {lead.utm_campaign && <p className="text-[10px] font-mono text-blue-800">Campaign: <span className="font-bold">{lead.utm_campaign}</span></p>}
                {lead.utm_medium && <p className="text-[10px] font-mono text-blue-700">Medium: {lead.utm_medium}</p>}
                {lead.utm_source && <p className="text-[10px] font-mono text-blue-700">Source: {lead.utm_source}</p>}
                {lead.utm_term && <p className="text-[10px] font-mono text-blue-700">Keyword: {lead.utm_term}</p>}
              </div>
            )}
          </div>

          {/* Event info — editable */}
          <div className="bg-gray-50 rounded-xl p-3 border border-gray-100 space-y-3">
            <p className="text-[10px] font-semibold text-gray-400 uppercase">Event Details</p>
            {/* Package — read only */}
            <div>
              <p className="text-[10px] font-semibold text-gray-400 uppercase mb-1">Package</p>
              <p className="text-sm font-semibold text-gray-800">{lead.product || '—'}</p>
            </div>
            {/* City — editable */}
            <div>
              <label className="text-[10px] font-semibold text-gray-400 uppercase mb-1 block">City</label>
              <select
                value={editCity}
                onChange={e => { setEditCity(e.target.value); saveField('city', e.target.value); }}
                className="w-full border border-gray-200 rounded-lg px-3 py-1.5 text-sm outline-none focus:border-orange-400 bg-white"
              >
                <option value="">— Select City —</option>
                {CITIES.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            {/* Event Date — editable */}
            <div>
              <label className="text-[10px] font-semibold text-gray-400 uppercase mb-1 block">Event Date</label>
              <input
                type="date"
                value={editDate}
                onChange={e => { setEditDate(e.target.value); saveField('date', e.target.value); }}
                className="w-full border border-gray-200 rounded-lg px-3 py-1.5 text-sm outline-none focus:border-orange-400 bg-white"
              />
              {lead.date && !editDate && (
                <p className="text-xs text-orange-600 mt-0.5">Current: {fmtEventDate(lead.date)}</p>
              )}
            </div>
            {/* Time Slot — editable */}
            <div>
              <label className="text-[10px] font-semibold text-gray-400 uppercase mb-1 block">Time Slot</label>
              <select
                value={editSlot}
                onChange={e => { setEditSlot(e.target.value); saveField('timeslot', e.target.value); }}
                className="w-full border border-gray-200 rounded-lg px-3 py-1.5 text-sm outline-none focus:border-orange-400 bg-white"
              >
                <option value="">— Select Time —</option>
                {TIME_SLOTS.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
              {lead.timeslot && !editSlot && (
                <p className="text-xs text-orange-600 mt-0.5">Current: {fmtTimeslot(lead.timeslot)}</p>
              )}
            </div>
          </div>

          {/* Venue */}
          {(lead.venue || lead.city) && (
            <div className="bg-gray-50 rounded-xl p-3">
              <p className="text-[10px] font-semibold text-gray-400 uppercase mb-1">Venue</p>
              <p className="text-sm text-gray-700">{[lead.venue, lead.city].filter(Boolean).join(', ')}</p>
              {mapLink && (
                <a href={mapLink} target="_blank" rel="noopener noreferrer"
                  className="text-xs text-blue-600 hover:underline mt-1 inline-flex items-center gap-1">
                  📍 Open in Google Maps
                </a>
              )}
            </div>
          )}

          {/* Notes */}
          {lead.notes && (
            <div className="bg-blue-50 rounded-xl p-3 border border-blue-100">
              <p className="text-[10px] font-semibold text-gray-400 uppercase mb-1">Customer Message</p>
              <p className="text-sm text-gray-700 whitespace-pre-wrap">{lead.notes}</p>
            </div>
          )}

          {/* Status */}
          <div>
            <p className="text-xs font-semibold text-gray-500 uppercase mb-2">Status</p>
            <select value={st} onChange={e => onStatusChange(lead, e.target.value)} disabled={saving}
              className="w-full text-sm font-bold px-4 py-2.5 rounded-xl border-0 outline-none cursor-pointer text-white"
              style={{ background: meta.badge }}>
              <option value="initiations">Initiations</option>
              <option value="followups">Follow Ups</option>
              <option value="cancelled">Cancelled</option>
            </select>
            {st === 'cancelled' && (lead as any).cancelReason && (
              <p className="text-xs mt-1 text-red-600 font-semibold">Reason: {(lead as any).cancelReason}</p>
            )}
          </div>

          {/* Assign + Pass */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <p className="text-xs font-semibold text-gray-500 uppercase mb-2">Assigned To</p>
              <select value={lead.assignee || ''} onChange={e => onUpdate('assignee', e.target.value)} disabled={saving}
                className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm outline-none focus:border-orange-400 bg-white">
                <option value="">— Agent —</option>
                {agents.map(a => <option key={a} value={a}>{a}</option>)}
              </select>
            </div>
            <div>
              <p className="text-xs font-semibold text-gray-500 uppercase mb-2">Pass To</p>
              <select value={(lead as any).passTo || ''} onChange={e => onUpdate('passTo' as keyof Lead, e.target.value)} disabled={saving}
                className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm outline-none focus:border-orange-400 bg-white">
                <option value="">— Agent —</option>
                {agents.map(a => <option key={a} value={a}>{a}</option>)}
              </select>
            </div>
          </div>

          {/* Follow-up */}
          <div>
            <p className="text-xs font-semibold text-gray-500 uppercase mb-2">Follow-up Date</p>
            <input type="date" value={lead.followup || ''} onChange={e => onUpdate('followup', e.target.value)}
              className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm outline-none focus:border-orange-400" />
          </div>

          {/* Internal notes — with Save button */}
          <div>
            <p className="text-xs font-semibold text-gray-500 uppercase mb-2">Internal Comments</p>
            <textarea
              value={editComment}
              onChange={e => { setEditComment(e.target.value); setCommentSaved(false); }}
              placeholder="Add internal comments…" rows={3}
              className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm outline-none focus:border-orange-400 resize-none"
            />
            <button
              onClick={() => { saveField('crmNotes', editComment); setCommentSaved(true); }}
              disabled={saving}
              className="mt-2 w-full bg-gray-700 hover:bg-gray-800 disabled:opacity-50 text-white font-semibold py-2 rounded-xl transition text-sm"
            >
              {commentSaved ? '✅ Comment Saved' : '💾 Save Comment'}
            </button>
          </div>

          {/* Call + WhatsApp CTAs */}
          <div className="grid grid-cols-2 gap-3">
            <a href={`tel:+91${lead.phone.replace(/\D/g, '').slice(-10)}`}
              className="flex items-center justify-center gap-2 w-full bg-gray-800 hover:bg-gray-900 text-white font-bold py-3.5 rounded-2xl transition text-sm">
              📞 Call Now
            </a>
            <a href={`https://wa.me/91${lead.phone.replace(/\D/g, '').slice(-10)}?text=Hi ${encodeURIComponent(lead.name || '')}, this is regarding your decoration enquiry.`}
              target="_blank" rel="noopener noreferrer"
              className="flex items-center justify-center gap-2 w-full bg-green-600 hover:bg-green-700 text-white font-bold py-3.5 rounded-2xl transition text-sm">
              💬 WhatsApp
            </a>
          </div>

          {/* Booked financials panel */}
          {st === 'booked' && (lead.amount || lead.vendorAmount || lead.profit) && (
            <div className="rounded-xl border border-green-200 bg-green-50 p-4">
              <p className="text-xs font-bold text-green-700 uppercase tracking-wide mb-3">💰 Booking Financials</p>
              <div className="grid grid-cols-2 gap-2">
                <div className="bg-white rounded-lg p-3 border border-green-100">
                  <p className="text-[10px] font-semibold text-gray-400 uppercase mb-1">Total Revenue</p>
                  <p className="text-base font-black text-gray-800">
                    {lead.amount ? '₹' + Number(lead.amount).toLocaleString('en-IN') : '—'}
                  </p>
                </div>
                <div className="bg-white rounded-lg p-3 border border-green-100">
                  <p className="text-[10px] font-semibold text-gray-400 uppercase mb-1">Vendor Amount</p>
                  <p className="text-base font-black text-gray-600">
                    {lead.vendorAmount ? '₹' + Number(lead.vendorAmount).toLocaleString('en-IN') : '—'}
                  </p>
                </div>
                <div className="bg-white rounded-lg p-3 border border-green-100">
                  <p className="text-[10px] font-semibold text-gray-400 uppercase mb-1">Net Profit</p>
                  <p className="text-base font-black text-green-700">
                    {lead.profit ? '₹' + Number(lead.profit).toLocaleString('en-IN') : (lead.amount && lead.vendorAmount ? '₹' + (Number(lead.amount) - Number(lead.vendorAmount)).toLocaleString('en-IN') : '—')}
                  </p>
                </div>
                <div className="bg-white rounded-lg p-3 border border-green-100">
                  <p className="text-[10px] font-semibold text-gray-400 uppercase mb-1">Advance Paid</p>
                  <p className="text-base font-black text-blue-700">
                    {lead.advance && Number(lead.advance) > 0 ? '₹' + Number(lead.advance).toLocaleString('en-IN') : '—'}
                  </p>
                </div>
              </div>
              {lead.amount && lead.vendorAmount && Number(lead.amount) > 0 && (
                <div className="mt-2 bg-white rounded-lg px-3 py-2 border border-green-100 flex items-center justify-between">
                  <span className="text-xs text-gray-500">Margin</span>
                  <span className="text-sm font-black text-green-700">
                    {Math.round(((Number(lead.profit || (Number(lead.amount) - Number(lead.vendorAmount)))) / Number(lead.amount)) * 100)}%
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Book Now CTA */}
          <button onClick={() => { onClose(); onBook(lead); }}
            className="w-full bg-orange-500 hover:bg-orange-600 text-white font-bold py-4 rounded-2xl transition text-sm flex items-center justify-center gap-2">
            {st === 'booked' ? '📋 Re-book / Edit Quotation' : '📋 Book Now — Create Quotation & Invoice'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Team Settings ─────────────────────────────────────────────────────────────
function TeamSettings({ agents, onSave, onBack }: {
  agents: string[]; onSave: (a: string[]) => void; onBack: () => void;
}) {
  const [list, setList] = useState([...agents]);
  const [newName, setNewName] = useState('');

  return (
    <div className="min-h-screen bg-gray-100">
      <div className="bg-gray-900 text-white px-4 py-3 flex items-center gap-3">
        <button onClick={onBack} className="text-orange-400 font-bold text-xl">‹</button>
        <div>
          <h1 className="font-bold">👥 Team Settings</h1>
          <p className="text-xs text-gray-400">Manage agent names</p>
        </div>
      </div>
      <div className="max-w-md mx-auto px-4 py-6 space-y-4">
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 space-y-2">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Current Agents</p>
          {list.length === 0 && <p className="text-sm text-gray-400 text-center py-4">No agents</p>}
          {list.map(name => (
            <div key={name} className="flex items-center justify-between bg-gray-50 rounded-xl px-4 py-3">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-orange-100 flex items-center justify-center text-sm font-bold text-orange-600">
                  {name[0].toUpperCase()}
                </div>
                <span className="font-semibold text-gray-800">{name}</span>
              </div>
              <button onClick={() => setList(l => l.filter(x => x !== name))}
                className="text-red-400 hover:text-red-600 w-7 h-7 rounded-full flex items-center justify-center hover:bg-red-50 font-bold">✕</button>
            </div>
          ))}
        </div>
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Add Agent</p>
          <div className="flex gap-2">
            <input value={newName} onChange={e => setNewName(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && newName.trim() && !list.includes(newName.trim())) { setList(l => [...l, newName.trim()]); setNewName(''); } }}
              placeholder="Agent name…"
              className="flex-1 border border-gray-200 rounded-xl px-4 py-2.5 text-sm outline-none focus:border-orange-400" />
            <button onClick={() => { const n = newName.trim(); if (n && !list.includes(n)) { setList(l => [...l, n]); setNewName(''); } }}
              className="bg-orange-500 hover:bg-orange-600 text-white font-bold px-5 py-2.5 rounded-xl transition text-sm">Add</button>
          </div>
        </div>
        <button onClick={() => onSave(list)}
          className="w-full bg-gray-800 hover:bg-gray-900 text-white font-bold py-3.5 rounded-xl transition text-sm">
          ✅ Save & Back to CRM
        </button>
        <button onClick={onBack} className="w-full text-sm text-gray-400 hover:text-gray-600 py-2">Cancel</button>
      </div>
    </div>
  );
}
