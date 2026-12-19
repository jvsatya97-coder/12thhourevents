'use client';
import { useState } from 'react';

const ADMIN_PIN = '12he2024';
const WA_NUM = '918073552837';

const SERVICE_PACKAGES = [
  // Birthday
  { name: 'Birthday Decoration - Basic', price: 1499 },
  { name: 'Birthday Decoration - Standard', price: 2499 },
  { name: 'Birthday Decoration - Premium', price: 3999 },
  { name: 'Birthday Decoration - Luxury', price: 5999 },
  // Anniversary
  { name: 'Anniversary Decoration - Romantic', price: 2999 },
  { name: 'Rose Setup', price: 1999 },
  { name: 'Candle Setup', price: 1499 },
  { name: 'Flower Wall', price: 3999 },
  // Balloon
  { name: 'Balloon Arch', price: 1999 },
  { name: 'Balloon Ceiling', price: 2499 },
  { name: 'Balloon Bouquet', price: 799 },
  { name: 'Surprise Room Decoration', price: 2999 },
  // Baby / Welcome
  { name: 'Baby Shower Decoration', price: 2499 },
  { name: 'Welcome Baby Decoration', price: 1999 },
  // Other
  { name: 'Bachelorette Decoration', price: 2499 },
  { name: 'Theme Decoration', price: 3499 },
  { name: 'Kids Activities Package', price: 1999 },
  { name: 'Photography', price: 2999 },
  { name: 'DJ & Sound', price: 4999 },
  { name: 'Cake', price: 999 },
  { name: 'Custom Package', price: 0 },
];

const ADD_ONS = [
  { name: 'LED Lights', price: 499 },
  { name: 'Fairy Lights', price: 299 },
  { name: 'Foil Balloons (set of 5)', price: 299 },
  { name: 'Photo Booth Props', price: 499 },
  { name: 'Welcome Arch', price: 799 },
  { name: 'Fog Machine', price: 999 },
  { name: 'Cold Pyro (2 pcs)', price: 1499 },
  { name: 'Rose Petals Path', price: 599 },
  { name: 'Personalized Banner', price: 399 },
  { name: 'Bubble Machine', price: 599 },
  { name: 'Extra Balloons (10 pcs)', price: 199 },
  { name: 'Neon Sign (rental)', price: 999 },
];

type LineItem = { id: string; name: string; price: number; qty: number; custom: boolean };

const uid = () => Math.random().toString(36).slice(2, 8);
const fmtINR = (n: number) => '₹' + n.toLocaleString('en-IN');

function formatDate(d: string) {
  if (!d) return '';
  const dt = new Date(d);
  return dt.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}

export default function QuotationClient() {
  const [pin, setPin] = useState('');
  const [authed, setAuthed] = useState(false);
  const [pinError, setPinError] = useState(false);

  // Form
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [eventType, setEventType] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [eventCity, setEventCity] = useState('');
  const [items, setItems] = useState<LineItem[]>([]);
  const [addOns, setAddOns] = useState<LineItem[]>([]);
  const [discount, setDiscount] = useState('');
  const [advance, setAdvance] = useState('');
  const [validity, setValidity] = useState('24');
  const [notes, setNotes] = useState('');
  const [agentName, setAgentName] = useState('Satya');

  // Package picker
  const [showPkgPicker, setShowPkgPicker] = useState(false);
  const [showAddOnPicker, setShowAddOnPicker] = useState(false);
  const [pkgSearch, setPkgSearch] = useState('');

  // Add package as line item
  const addPackage = (pkg: { name: string; price: number }) => {
    setItems(prev => [...prev, { id: uid(), name: pkg.name, price: pkg.price, qty: 1, custom: pkg.price === 0 }]);
    setShowPkgPicker(false);
    setPkgSearch('');
  };

  const addAddOn = (ao: { name: string; price: number }) => {
    setAddOns(prev => [...prev, { id: uid(), name: ao.name, price: ao.price, qty: 1, custom: false }]);
    setShowAddOnPicker(false);
  };

  const updateItem = (id: string, field: 'name' | 'price' | 'qty', val: string | number, isAddOn: boolean) => {
    const setter = isAddOn ? setAddOns : setItems;
    setter(prev => prev.map(i => i.id === id ? { ...i, [field]: val } : i));
  };

  const removeItem = (id: string, isAddOn: boolean) => {
    const setter = isAddOn ? setAddOns : setItems;
    setter(prev => prev.filter(i => i.id !== id));
  };

  const subtotal = [...items, ...addOns].reduce((s, i) => s + i.price * i.qty, 0);
  const discountNum = parseFloat(discount) || 0;
  const discountAmt = discountNum > 0 ? Math.round(subtotal * discountNum / 100) : 0;
  const total = subtotal - discountAmt;
  const advanceNum = parseFloat(advance) || 0;
  const balance = total - advanceNum;

  const buildWhatsAppMsg = () => {
    const lines: string[] = [];
    lines.push(`✨ *Quotation from 12th Hour Events*`);
    lines.push(`━━━━━━━━━━━━━━━━━━━`);
    lines.push(`👤 *Client:* ${clientName}`);
    if (eventType) lines.push(`🎉 *Event:* ${eventType}`);
    if (eventDate) lines.push(`📅 *Date:* ${formatDate(eventDate)}`);
    if (eventCity) lines.push(`📍 *City:* ${eventCity}`);
    lines.push(``);
    lines.push(`📦 *Packages:*`);
    items.forEach(i => {
      lines.push(`  • ${i.name} × ${i.qty} — ${fmtINR(i.price * i.qty)}`);
    });
    if (addOns.length > 0) {
      lines.push(``);
      lines.push(`✨ *Add-ons:*`);
      addOns.forEach(i => {
        lines.push(`  • ${i.name} × ${i.qty} — ${fmtINR(i.price * i.qty)}`);
      });
    }
    lines.push(``);
    lines.push(`━━━━━━━━━━━━━━━━━━━`);
    if (discountNum > 0) {
      lines.push(`Subtotal: ${fmtINR(subtotal)}`);
      lines.push(`Discount (${discountNum}%): −${fmtINR(discountAmt)}`);
    }
    lines.push(`💰 *Total: ${fmtINR(total)}*`);
    if (advanceNum > 0) {
      lines.push(`Advance: ${fmtINR(advanceNum)}`);
      lines.push(`Balance: ${fmtINR(balance)}`);
    }
    lines.push(``);
    if (validity) lines.push(`⏱ *Valid for:* ${validity} hours`);
    if (notes) lines.push(`📝 *Notes:* ${notes}`);
    lines.push(``);
    if (agentName) lines.push(`_— ${agentName}, 12th Hour Events_`);
    return lines.join('\n');
  };

  const handleSendWA = () => {
    if (!clientPhone.trim()) { alert('Enter client phone number'); return; }
    if (items.length === 0) { alert('Add at least one package'); return; }
    const rawPhone = clientPhone.replace(/\D/g, '');
    const phone = rawPhone.length === 10 ? '91' + rawPhone : rawPhone;
    const msg = buildWhatsAppMsg();
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(msg)}`, '_blank');
  };

  const handleCopyMsg = async () => {
    if (items.length === 0) { alert('Add at least one package'); return; }
    const msg = buildWhatsAppMsg();
    try {
      await navigator.clipboard.writeText(msg);
      alert('Quotation copied to clipboard!');
    } catch {
      // Fallback: show in a textarea
      const ta = document.createElement('textarea');
      ta.value = msg;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      alert('Quotation copied!');
    }
  };

  const handleSavePDF = () => {
    if (items.length === 0) { alert('Add at least one package'); return; }
    const rows = [...items, ...addOns].map(i =>
      `<tr><td>${i.name}</td><td style="text-align:center">${i.qty}</td><td style="text-align:right">₹${(i.price).toLocaleString('en-IN')}</td><td style="text-align:right">₹${(i.price * i.qty).toLocaleString('en-IN')}</td></tr>`
    ).join('');
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Quotation - ${clientName}</title>
<style>
  body { font-family: Arial, sans-serif; padding: 40px; color: #111; max-width: 700px; margin: auto; }
  .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #f97316; padding-bottom: 16px; margin-bottom: 24px; }
  .brand { font-size: 22px; font-weight: 900; color: #f97316; }
  .brand small { display: block; font-size: 12px; color: #666; font-weight: 400; }
  .title { font-size: 28px; font-weight: 900; color: #111; margin-bottom: 20px; }
  .meta { background: #fff7ed; border-radius: 10px; padding: 14px 18px; margin-bottom: 24px; display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .meta-item { font-size: 13px; } .meta-item span { font-weight: 700; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
  th { background: #f97316; color: white; padding: 10px 12px; text-align: left; font-size: 13px; }
  th:last-child, th:nth-child(3) { text-align: right; }
  th:nth-child(2) { text-align: center; }
  td { padding: 9px 12px; font-size: 13px; border-bottom: 1px solid #f3f4f6; }
  .totals { margin-left: auto; width: 240px; }
  .totals div { display: flex; justify-content: space-between; padding: 5px 0; font-size: 13px; border-bottom: 1px solid #f3f4f6; }
  .totals .grand { font-weight: 900; font-size: 16px; color: #f97316; border-bottom: none; padding-top: 10px; }
  .footer { margin-top: 32px; padding-top: 16px; border-top: 1px solid #e5e7eb; font-size: 12px; color: #666; }
  .validity { background: #fef3c7; border-radius: 8px; padding: 10px 14px; font-size: 13px; margin-bottom: 20px; }
  @media print { body { padding: 20px; } }
</style></head><body>
<div class="header">
  <div class="brand">12th Hour Events<small>12thhourevents.in</small></div>
  <div style="text-align:right;font-size:12px;color:#666">
    <div>Date: ${new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</div>
    ${agentName ? `<div>Agent: ${agentName}</div>` : ''}
  </div>
</div>
<div class="title">Quotation</div>
<div class="meta">
  <div class="meta-item">Client: <span>${clientName}</span></div>
  ${clientPhone ? `<div class="meta-item">Phone: <span>${clientPhone}</span></div>` : ''}
  ${eventType ? `<div class="meta-item">Event: <span>${eventType}</span></div>` : ''}
  ${eventDate ? `<div class="meta-item">Date: <span>${formatDate(eventDate)}</span></div>` : ''}
  ${eventCity ? `<div class="meta-item">City: <span>${eventCity}</span></div>` : ''}
</div>
<table>
  <thead><tr><th>Description</th><th>Qty</th><th>Rate</th><th>Amount</th></tr></thead>
  <tbody>${rows}</tbody>
</table>
<div class="totals">
  <div><span>Subtotal</span><span>₹${subtotal.toLocaleString('en-IN')}</span></div>
  ${discountAmt > 0 ? `<div><span>Discount (${discountNum}%)</span><span>−₹${discountAmt.toLocaleString('en-IN')}</span></div>` : ''}
  <div class="grand"><span>Total</span><span>₹${total.toLocaleString('en-IN')}</span></div>
  ${advanceNum > 0 ? `<div><span>Advance Paid</span><span>₹${advanceNum.toLocaleString('en-IN')}</span></div><div><span>Balance Due</span><span>₹${balance.toLocaleString('en-IN')}</span></div>` : ''}
</div>
${validity ? `<div class="validity">⏱ This quotation is valid for <strong>${validity} hours</strong> from the date above.</div>` : ''}
${notes ? `<div style="font-size:13px;margin-bottom:16px"><strong>Notes:</strong> ${notes}</div>` : ''}
<div class="footer">Thank you for considering 12th Hour Events! To confirm this booking, reply YES on WhatsApp or call us.<br>12thhourevents.in</div>
</body></html>`;
    const win = window.open('', '_blank');
    if (win) {
      win.document.write(html);
      win.document.close();
      win.focus();
      setTimeout(() => win.print(), 500);
    }
  };

  const handleReset = () => {
    setClientName(''); setClientPhone(''); setEventType(''); setEventDate('');
    setEventCity(''); setItems([]); setAddOns([]); setDiscount('');
    setAdvance(''); setNotes(''); setValidity('24');
  };

  const filteredPkgs = SERVICE_PACKAGES.filter(p =>
    !pkgSearch || p.name.toLowerCase().includes(pkgSearch.toLowerCase())
  );

  // ── PIN screen ──────────────────────────────────────────────────
  if (!authed) return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-lg p-8 w-full max-w-sm text-center">
        <div className="text-4xl mb-3">💬</div>
        <h1 className="text-xl font-bold text-gray-800 mb-1">Quotation Sender</h1>
        <p className="text-sm text-gray-500 mb-6">12th Hour Events</p>
        <input
          type="password" placeholder="Enter PIN" value={pin}
          onChange={e => { setPin(e.target.value); setPinError(false); }}
          onKeyDown={e => { if (e.key === 'Enter') { if (pin === ADMIN_PIN) setAuthed(true); else setPinError(true); } }}
          className="w-full border border-gray-300 rounded-xl px-4 py-3 text-center text-lg tracking-widest outline-none focus:border-orange-400 mb-3"
        />
        {pinError && <p className="text-red-500 text-sm mb-3">Wrong PIN</p>}
        <button
          onClick={() => { if (pin === ADMIN_PIN) setAuthed(true); else setPinError(true); }}
          className="w-full bg-orange-500 hover:bg-orange-600 text-white font-bold py-3 rounded-xl transition"
        >Enter</button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-gray-50 pb-32">
      {/* Header */}
      <div className="bg-white border-b border-gray-200 sticky top-0 z-10 px-4 py-3 flex items-center justify-between">
        <div>
          <h1 className="font-bold text-gray-800">💬 Quotation Sender</h1>
          <p className="text-xs text-gray-400">12th Hour Events</p>
        </div>
        <div className="flex gap-2">
          <a href="/admin/invoice" className="text-xs font-bold px-3 py-2 rounded-xl bg-green-50 text-green-700 border border-green-200">🧾 Invoice</a>
          <a href="/admin/gallery" className="text-xs font-bold px-3 py-2 rounded-xl bg-pink-50 text-pink-700 border border-pink-200">🖼 Gallery</a>
          <a href="/admin/leads" className="text-xs font-bold px-3 py-2 rounded-xl bg-blue-50 text-blue-600 border border-blue-200">📊 CRM</a>
          <a href="/admin" className="text-xs font-bold px-3 py-2 rounded-xl bg-gray-100 text-gray-600 border border-gray-200">⚙️ Admin</a>
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 py-5 space-y-5">

        {/* Client Details */}
        <div className="bg-white rounded-2xl p-5 shadow-sm space-y-4">
          <h2 className="font-bold text-gray-700 text-sm uppercase tracking-wide">👤 Client Details</h2>
          <div>
            <label className="text-xs text-gray-500 font-semibold block mb-1">Client Name *</label>
            <input
              placeholder="Full name"
              value={clientName} onChange={e => setClientName(e.target.value)}
              className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm outline-none focus:border-orange-400"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-gray-500 font-semibold block mb-1">Phone *</label>
              <input
                placeholder="10-digit mobile"
                value={clientPhone} onChange={e => setClientPhone(e.target.value)}
                type="tel" inputMode="numeric"
                className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm outline-none focus:border-orange-400"
              />
            </div>
            <div>
              <label className="text-xs text-gray-500 font-semibold block mb-1">City</label>
              <input
                placeholder="Delhi, Hyderabad…"
                value={eventCity} onChange={e => setEventCity(e.target.value)}
                className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm outline-none focus:border-orange-400"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-gray-500 font-semibold block mb-1">Event Type</label>
              <input
                placeholder="Birthday, Anniversary…"
                value={eventType} onChange={e => setEventType(e.target.value)}
                className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm outline-none focus:border-orange-400"
              />
            </div>
            <div>
              <label className="text-xs text-gray-500 font-semibold block mb-1">Event Date</label>
              <input
                type="date"
                value={eventDate} onChange={e => setEventDate(e.target.value)}
                min={new Date().toISOString().slice(0, 10)}
                className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm outline-none focus:border-orange-400"
              />
            </div>
          </div>
          <div>
            <label className="text-xs text-gray-500 font-semibold block mb-1">Booked By (Agent)</label>
            <select
              value={agentName} onChange={e => setAgentName(e.target.value)}
              className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm outline-none focus:border-orange-400 bg-white"
            >
              <option>Satya</option>
              <option>Mahesh</option>
              <option>Chaitanya</option>
            </select>
          </div>
        </div>

        {/* Packages */}
        <div className="bg-white rounded-2xl p-5 shadow-sm space-y-3">
          <h2 className="font-bold text-gray-700 text-sm uppercase tracking-wide">📦 Packages</h2>

          {items.map((item, idx) => (
            <div key={item.id} className="border border-gray-100 rounded-xl p-3 bg-gray-50">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-gray-400">Package {idx + 1}</span>
                <button onClick={() => removeItem(item.id, false)} className="text-red-400 hover:text-red-600 text-sm font-bold">✕</button>
              </div>
              <input
                value={item.name}
                onChange={e => updateItem(item.id, 'name', e.target.value, false)}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-orange-400 mb-2"
                placeholder="Package name"
              />
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-xs text-gray-400 block mb-1">Qty</label>
                  <input
                    type="number" min="1" value={item.qty}
                    onChange={e => updateItem(item.id, 'qty', parseInt(e.target.value) || 1, false)}
                    className="w-full border border-gray-200 rounded-lg px-2 py-2 text-sm outline-none focus:border-orange-400 text-center"
                  />
                </div>
                <div>
                  <label className="text-xs text-gray-400 block mb-1">Price (₹)</label>
                  <input
                    type="number" min="0" value={item.price || ''}
                    onChange={e => updateItem(item.id, 'price', parseFloat(e.target.value) || 0, false)}
                    className="w-full border border-gray-200 rounded-lg px-2 py-2 text-sm outline-none focus:border-orange-400"
                    placeholder="0"
                  />
                </div>
                <div>
                  <label className="text-xs text-gray-400 block mb-1">Amount</label>
                  <div className="border border-gray-100 rounded-lg px-2 py-2 text-sm font-semibold text-orange-600 bg-white">
                    {fmtINR(item.price * item.qty)}
                  </div>
                </div>
              </div>
            </div>
          ))}

          {/* Package picker */}
          {showPkgPicker ? (
            <div className="border-2 border-orange-200 rounded-xl p-3 bg-orange-50">
              <div className="flex items-center gap-2 mb-2">
                <input
                  autoFocus
                  placeholder="Search packages…"
                  value={pkgSearch} onChange={e => setPkgSearch(e.target.value)}
                  className="flex-1 border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-orange-400"
                />
                <button onClick={() => { setShowPkgPicker(false); setPkgSearch(''); }} className="text-gray-400 font-bold px-2">✕</button>
              </div>
              <div className="max-h-48 overflow-y-auto space-y-1">
                {filteredPkgs.map(pkg => (
                  <button
                    key={pkg.name}
                    onClick={() => addPackage(pkg)}
                    className="w-full text-left flex items-center justify-between px-3 py-2 rounded-lg hover:bg-orange-100 transition text-sm"
                  >
                    <span className="text-gray-700">{pkg.name}</span>
                    <span className="text-orange-600 font-bold ml-2 flex-none">{pkg.price > 0 ? fmtINR(pkg.price) : 'Custom'}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <button
              onClick={() => setShowPkgPicker(true)}
              className="w-full border-2 border-dashed border-orange-200 text-orange-500 font-semibold rounded-xl py-3 text-sm hover:bg-orange-50 transition"
            >
              + Add Package
            </button>
          )}
        </div>

        {/* Add-ons */}
        <div className="bg-white rounded-2xl p-5 shadow-sm space-y-3">
          <h2 className="font-bold text-gray-700 text-sm uppercase tracking-wide">✨ Add-ons</h2>

          {addOns.map((item, idx) => (
            <div key={item.id} className="border border-gray-100 rounded-xl p-3 bg-gray-50">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-gray-400">Add-on {idx + 1}</span>
                <button onClick={() => removeItem(item.id, true)} className="text-red-400 hover:text-red-600 text-sm font-bold">✕</button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-1">
                  <label className="text-xs text-gray-400 block mb-1">Qty</label>
                  <input
                    type="number" min="1" value={item.qty}
                    onChange={e => updateItem(item.id, 'qty', parseInt(e.target.value) || 1, true)}
                    className="w-full border border-gray-200 rounded-lg px-2 py-2 text-sm outline-none focus:border-orange-400 text-center"
                  />
                </div>
                <div className="col-span-1">
                  <label className="text-xs text-gray-400 block mb-1">Price (₹)</label>
                  <input
                    type="number" min="0" value={item.price || ''}
                    onChange={e => updateItem(item.id, 'price', parseFloat(e.target.value) || 0, true)}
                    className="w-full border border-gray-200 rounded-lg px-2 py-2 text-sm outline-none focus:border-orange-400"
                  />
                </div>
                <div className="col-span-1">
                  <label className="text-xs text-gray-400 block mb-1">Amount</label>
                  <div className="border border-gray-100 rounded-lg px-2 py-2 text-sm font-semibold text-orange-600 bg-white">
                    {fmtINR(item.price * item.qty)}
                  </div>
                </div>
              </div>
              <input
                value={item.name}
                onChange={e => updateItem(item.id, 'name', e.target.value, true)}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-orange-400 mt-2"
              />
            </div>
          ))}

          {showAddOnPicker ? (
            <div className="border-2 border-purple-200 rounded-xl p-3 bg-purple-50">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-purple-600">Pick add-on</span>
                <button onClick={() => setShowAddOnPicker(false)} className="text-gray-400 font-bold">✕</button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {ADD_ONS.map(ao => (
                  <button
                    key={ao.name}
                    onClick={() => addAddOn(ao)}
                    className="text-left flex items-center justify-between px-3 py-2 rounded-lg bg-white border border-purple-100 hover:bg-purple-100 transition text-sm"
                  >
                    <span className="text-gray-700 text-xs">{ao.name}</span>
                    <span className="text-purple-600 font-bold text-xs ml-1 flex-none">{fmtINR(ao.price)}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <button
              onClick={() => setShowAddOnPicker(true)}
              className="w-full border-2 border-dashed border-purple-200 text-purple-500 font-semibold rounded-xl py-3 text-sm hover:bg-purple-50 transition"
            >
              + Add Add-on
            </button>
          )}
        </div>

        {/* Pricing Summary */}
        <div className="bg-white rounded-2xl p-5 shadow-sm space-y-3">
          <h2 className="font-bold text-gray-700 text-sm uppercase tracking-wide">💰 Pricing</h2>

          <div className="flex items-center justify-between py-2 border-b border-gray-100">
            <span className="text-sm text-gray-600">Subtotal</span>
            <span className="font-bold text-gray-800">{fmtINR(subtotal)}</span>
          </div>

          <div className="flex items-center gap-3">
            <label className="text-sm text-gray-600 whitespace-nowrap">Discount %</label>
            <div className="relative flex-1">
              <input
                type="number" min="0" max="100" placeholder="0"
                value={discount} onChange={e => setDiscount(e.target.value)}
                className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm outline-none focus:border-orange-400"
              />
            </div>
            {discountAmt > 0 && (
              <span className="text-green-600 font-bold text-sm flex-none">−{fmtINR(discountAmt)}</span>
            )}
          </div>

          <div className={`flex items-center justify-between py-3 px-4 rounded-xl ${discountAmt > 0 ? 'bg-green-50' : 'bg-orange-50'}`}>
            <span className="font-bold text-gray-700">Total</span>
            <span className="text-xl font-extrabold text-orange-600">{fmtINR(total)}</span>
          </div>

          <div className="flex items-center gap-3">
            <label className="text-sm text-gray-600 whitespace-nowrap">Advance (₹)</label>
            <div className="relative flex-1">
              <span className="absolute left-3 top-2.5 text-gray-400 text-sm">₹</span>
              <input
                type="number" min="0" placeholder="0"
                value={advance} onChange={e => setAdvance(e.target.value)}
                className="w-full border border-gray-200 rounded-xl pl-7 pr-3 py-2.5 text-sm outline-none focus:border-orange-400"
              />
            </div>
          </div>

          {advanceNum > 0 && (
            <div className="flex items-center justify-between py-2 px-4 bg-blue-50 rounded-xl">
              <span className="text-sm text-blue-700 font-semibold">Balance Due</span>
              <span className="font-bold text-blue-700">{fmtINR(balance)}</span>
            </div>
          )}
        </div>

        {/* Options */}
        <div className="bg-white rounded-2xl p-5 shadow-sm space-y-4">
          <h2 className="font-bold text-gray-700 text-sm uppercase tracking-wide">⚙️ Options</h2>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-gray-500 font-semibold block mb-1">Valid For</label>
              <select
                value={validity} onChange={e => setValidity(e.target.value)}
                className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm outline-none focus:border-orange-400 bg-white"
              >
                <option value="12">12 hours</option>
                <option value="24">24 hours</option>
                <option value="48">48 hours</option>
                <option value="72">72 hours</option>
              </select>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label className="text-xs text-gray-500 font-semibold block mb-1">Notes / Terms</label>
              <textarea
                placeholder="Pricing subject to change, travel charges extra…"
                value={notes} onChange={e => setNotes(e.target.value)}
                rows={2}
                className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm outline-none focus:border-orange-400 resize-none"
              />
            </div>
          </div>
        </div>

        {/* Preview */}
        {items.length > 0 && clientName && (
          <div className="bg-white rounded-2xl p-5 shadow-sm">
            <h2 className="font-bold text-gray-700 text-sm uppercase tracking-wide mb-3">👁 Preview</h2>
            <div className="bg-gray-50 rounded-xl p-4 text-xs text-gray-700 font-mono whitespace-pre-wrap leading-relaxed max-h-72 overflow-y-auto">
              {buildWhatsAppMsg()}
            </div>
          </div>
        )}

      </div>

      {/* Fixed bottom action bar */}
      <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 px-4 py-3 z-20"
        style={{ paddingBottom: 'calc(12px + env(safe-area-inset-bottom, 0px))' }}>
        <div className="max-w-2xl mx-auto flex gap-2">
          <button
            onClick={handleReset}
            className="border border-gray-200 text-gray-500 font-semibold py-3 px-3 rounded-xl text-sm hover:bg-gray-50 transition"
          >
            🔄
          </button>
          <button
            onClick={handleSavePDF}
            className="border-2 border-red-400 text-red-600 font-bold py-3 px-3 rounded-xl text-sm hover:bg-red-50 transition"
          >
            📄 PDF
          </button>
          <button
            onClick={handleCopyMsg}
            className="flex-1 border-2 border-orange-500 text-orange-600 font-bold py-3 rounded-xl text-sm hover:bg-orange-50 transition"
          >
            📋 Copy
          </button>
          <button
            onClick={handleSendWA}
            className="flex-1 bg-green-500 hover:bg-green-600 text-white font-bold py-3 rounded-xl text-sm shadow-md transition"
          >
            📲 WhatsApp
          </button>
        </div>
      </div>
    </div>
  );
}
