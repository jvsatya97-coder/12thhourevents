// Proforma / Tax invoice logic for the CRM: GST maths, numbering, printable HTML, CSV.

export type DocType = 'proforma' | 'tax';
export type DocStatus = 'issued' | 'paid' | 'converted' | 'cancelled';

export type LineItem = { id: string; description: string; qty: number; rate: number };

export type BizProfile = {
  legalName: string;
  gstin: string;
  pan: string;
  address: string;
  state: string;
  phone: string;
  email: string;
  bank: string; // free text: account name / number / IFSC / UPI
};

export type DocForm = {
  type: DocType;
  no: string;
  date: string;
  validUntil: string; // proforma only
  refNo: string; // e.g. proforma number a tax invoice is raised against
  clientName: string;
  clientPhone: string;
  clientEmail: string;
  clientGstin: string;
  clientAddress: string;
  placeOfSupply: string; // state
  eventDate: string;
  eventTime: string;
  eventVenue: string;
  eventCity: string;
  items: LineItem[];
  discount: number;
  gstRate: number; // percent
  inclusive: boolean; // entered rates already include GST
  sac: string;
  advance: number;
  notes: string;
  agentName: string;
};

export type SavedDoc = {
  id: string;
  status: DocStatus;
  createdAt: number;
  form: DocForm;
  total: number;
};

export const DEFAULT_BIZ: BizProfile = {
  legalName: '12th Hour Events',
  gstin: '',
  pan: '',
  address: '',
  state: 'Andhra Pradesh',
  phone: '+91 80735 52837',
  email: '12thhourevents@gmail.com',
  bank: '',
};

export const STATES = [
  'Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh',
  'Chhattisgarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana',
  'Himachal Pradesh', 'Jammu and Kashmir', 'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep',
  'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Puducherry',
  'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand',
  'West Bengal',
];

// SAC 998596 = event planning / management services
export const DEFAULT_SAC = '998596';

export const makeId = () => Math.random().toString(36).slice(2, 8);
export const emptyItem = (): LineItem => ({ id: makeId(), description: '', qty: 1, rate: 0 });

/** Indian financial year label, e.g. 2026-12 -> "2627", 2026-02 -> "2526" */
export function fyLabel(dateStr?: string): string {
  const d = dateStr ? new Date(dateStr) : new Date();
  const y = d.getFullYear();
  const start = d.getMonth() >= 3 ? y : y - 1;
  return String(start).slice(2) + String(start + 1).slice(2);
}

/** GST rule: invoice number max 16 chars, letters/digits/-/ only. e.g. INV/2627/001 */
export function seriesKey(type: DocType, dateStr?: string) {
  return `${type === 'tax' ? 'INV' : 'PI'}/${fyLabel(dateStr)}`;
}
export function formatNo(key: string, n: number) {
  return `${key}/${String(n).padStart(3, '0')}`;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

export type Totals = {
  gross: number; // items - discount, as entered
  taxable: number;
  tax: number;
  cgst: number;
  sgst: number;
  igst: number;
  intra: boolean;
  roundOff: number;
  total: number;
  balance: number;
};

export function calcTotals(f: DocForm, bizState: string): Totals {
  const sub = f.items.reduce((s, i) => s + (Number(i.qty) || 0) * (Number(i.rate) || 0), 0);
  const gross = Math.max(0, sub - (Number(f.discount) || 0));
  const rate = Number(f.gstRate) || 0;
  let taxable: number, tax: number;
  if (f.inclusive) {
    taxable = r2(gross / (1 + rate / 100));
    tax = r2(gross - taxable);
  } else {
    taxable = r2(gross);
    tax = r2(gross * rate / 100);
  }
  const intra = !f.placeOfSupply || f.placeOfSupply === bizState;
  const half = r2(tax / 2);
  const cgst = intra ? half : 0;
  const sgst = intra ? r2(tax - half) : 0;
  const igst = intra ? 0 : tax;
  const exact = taxable + tax;
  const total = Math.round(exact);
  const roundOff = r2(total - exact);
  const balance = total - (Number(f.advance) || 0);
  return { gross, taxable, tax, cgst, sgst, igst, intra, roundOff, total, balance };
}

// ── Amount in words (Indian system) ──────────────────────────────────────────
const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve',
  'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
function below100(n: number) { return n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + ONES[n % 10] : ''); }
function below1000(n: number) {
  const h = Math.floor(n / 100), r = n % 100;
  return (h ? ONES[h] + ' Hundred' + (r ? ' ' : '') : '') + (r ? below100(r) : '');
}
export function rupeesInWords(amount: number): string {
  let n = Math.floor(Math.abs(amount));
  if (n === 0) return 'Zero Rupees Only';
  const parts: string[] = [];
  const crore = Math.floor(n / 10000000); n %= 10000000;
  const lakh = Math.floor(n / 100000); n %= 100000;
  const thousand = Math.floor(n / 1000); n %= 1000;
  if (crore) parts.push(below1000(crore) + ' Crore');
  if (lakh) parts.push(below100(lakh) + ' Lakh');
  if (thousand) parts.push(below100(thousand) + ' Thousand');
  if (n) parts.push(below1000(n));
  return 'Rupees ' + parts.join(' ') + ' Only';
}

// ── Printable HTML ──────────────────────────────────────────────────────────
const esc = (s: string) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
const money = (n: number) => '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 });
const fmtDate = (d: string) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const fmtTime = (t: string) => {
  if (!t) return '';
  const [h, m] = t.split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
};

export const DEFAULT_TERMS: Record<DocType, string> = {
  proforma:
    'This is a proforma invoice and not a tax invoice. It is issued only to confirm the booking and the amount payable.\n' +
    'Booking is confirmed once the advance is received. A tax invoice will be issued for the payment received.\n' +
    'Balance is payable before / on the day of the event unless agreed otherwise.',
  tax: 'Goods and services once supplied are not returnable. Subject to local jurisdiction.\nBalance, if any, is payable as per the agreed terms.',
};

export function buildDocHtml(f: DocForm, biz: BizProfile, opts: { autoPrint?: boolean } = {}): string {
  const t = calcTotals(f, biz.state);
  const isTax = f.type === 'tax';
  const title = isTax ? 'TAX INVOICE' : 'PROFORMA INVOICE';
  const items = f.items.filter(i => i.description || i.rate);
  const rate = Number(f.gstRate) || 0;
  const unitTaxable = (i: LineItem) => {
    const line = (Number(i.qty) || 0) * (Number(i.rate) || 0);
    return f.inclusive ? line / (1 + rate / 100) : line;
  };
  const th = 'padding:8px 10px;font-size:10px;font-weight:700;color:#9a3412;text-transform:uppercase;letter-spacing:.5px;background:#fff7ed;';
  const td = 'padding:9px 10px;border-bottom:1px solid #f3f4f6;font-size:12.5px;';
  const rows = items.map((i, idx) => `<tr>
      <td style="${td}color:#9ca3af">${idx + 1}</td>
      <td style="${td}color:#374151">${esc(i.description) || '—'}</td>
      <td style="${td}text-align:center;color:#6b7280">${esc(f.sac)}</td>
      <td style="${td}text-align:center;color:#6b7280">${i.qty}</td>
      <td style="${td}text-align:right;color:#6b7280">${money(r2(unitTaxable(i) / (Number(i.qty) || 1)))}</td>
      <td style="${td}text-align:right;font-weight:600;color:#1f2937">${money(r2(unitTaxable(i)))}</td>
    </tr>`).join('') || `<tr><td colspan="6" style="${td}text-align:center;color:#9ca3af">No items</td></tr>`;

  const line = (label: string, val: string, strong = false, color = '#374151') =>
    `<div style="display:flex;justify-content:space-between;padding:5px 0;font-size:${strong ? 14 : 12.5}px;${strong ? 'font-weight:800;border-top:1.5px solid #1f2937;margin-top:4px;padding-top:8px;' : 'border-bottom:1px solid #f3f4f6;'}">
       <span style="color:${strong ? '#111827' : '#6b7280'}">${label}</span><span style="font-weight:${strong ? 800 : 600};color:${color}">${val}</span></div>`;

  const taxLines = t.intra
    ? line(`CGST @ ${rate / 2}%`, money(t.cgst)) + line(`SGST @ ${rate / 2}%`, money(t.sgst))
    : line(`IGST @ ${rate}%`, money(t.igst));

  const adv = Number(f.advance) || 0;
  const terms = (f.notes ? f.notes + '\n\n' : '') + DEFAULT_TERMS[f.type];

  return `<!DOCTYPE html><html><head><meta charset="utf-8">
<title>12HE-${isTax ? 'TaxInvoice' : 'Proforma'}-${esc((f.clientName || 'Client').replace(/\s+/g, '-'))}-${esc(f.no.replace(/\//g, '-'))}</title>
<style>*{margin:0;padding:0;box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;background:#fff;color:#1f2937}@page{margin:12mm;size:A4}</style></head><body>
<div style="max-width:760px;margin:0 auto;">
  <div style="display:flex;justify-content:space-between;align-items:flex-start;padding:22px 26px;background:linear-gradient(135deg,#f97316,#ef4444);color:#fff;">
    <div>
      <div style="font-size:21px;font-weight:800">${esc(biz.legalName)}</div>
      <div style="font-size:11px;margin-top:6px;line-height:1.7;color:rgba(255,255,255,.88)">
        ${biz.address ? esc(biz.address) + '<br>' : ''}${biz.state ? esc(biz.state) + '<br>' : ''}
        ${biz.gstin ? 'GSTIN: <b>' + esc(biz.gstin) + '</b>' : ''}${biz.gstin && biz.pan ? ' · ' : ''}${biz.pan ? 'PAN: ' + esc(biz.pan) : ''}
        ${(biz.gstin || biz.pan) ? '<br>' : ''}${esc(biz.phone)} · ${esc(biz.email)}
      </div>
    </div>
    <div style="text-align:right">
      <div style="font-size:11px;letter-spacing:1.5px;font-weight:700;color:rgba(255,255,255,.85)">${title}</div>
      <div style="font-size:19px;font-weight:800;margin-top:4px">${esc(f.no)}</div>
      <div style="font-size:11px;margin-top:4px;color:rgba(255,255,255,.85)">Date: ${fmtDate(f.date)}</div>
      ${!isTax && f.validUntil ? `<div style="font-size:11px;color:rgba(255,255,255,.85)">Valid until: ${fmtDate(f.validUntil)}</div>` : ''}
      ${f.refNo ? `<div style="font-size:11px;color:rgba(255,255,255,.85)">Ref: ${esc(f.refNo)}</div>` : ''}
    </div>
  </div>

  <div style="padding:22px 26px;">
    ${!isTax ? `<div style="background:#fffbeb;border:1px solid #fde68a;color:#92400e;font-size:11.5px;padding:8px 12px;border-radius:8px;margin-bottom:16px;">This is a proforma invoice, not a tax invoice. A tax invoice will be issued for the payment received.</div>` : ''}
    <div style="display:flex;gap:24px;margin-bottom:20px;">
      <div style="flex:1">
        <div style="font-size:10px;font-weight:700;color:#9ca3af;text-transform:uppercase;letter-spacing:1px;margin-bottom:6px">Bill To</div>
        <div style="font-size:14px;font-weight:700">${esc(f.clientName) || '—'}</div>
        ${f.clientAddress ? `<div style="font-size:12px;color:#4b5563;margin-top:2px;white-space:pre-wrap">${esc(f.clientAddress)}</div>` : ''}
        ${f.clientGstin ? `<div style="font-size:12px;color:#374151;margin-top:2px">GSTIN: <b>${esc(f.clientGstin)}</b></div>` : ''}
        ${f.clientPhone ? `<div style="font-size:12px;color:#4b5563;margin-top:2px">${esc(f.clientPhone)}</div>` : ''}
        ${f.clientEmail ? `<div style="font-size:12px;color:#4b5563">${esc(f.clientEmail)}</div>` : ''}
        ${f.placeOfSupply ? `<div style="font-size:12px;color:#374151;margin-top:4px">Place of supply: <b>${esc(f.placeOfSupply)}</b></div>` : ''}
      </div>
      <div style="flex:1">
        <div style="font-size:10px;font-weight:700;color:#9ca3af;text-transform:uppercase;letter-spacing:1px;margin-bottom:6px">Event</div>
        ${f.eventDate ? `<div style="font-size:12.5px">${fmtDate(f.eventDate)}${f.eventTime ? ', ' + fmtTime(f.eventTime) : ''}</div>` : ''}
        ${f.eventCity ? `<div style="font-size:12.5px;margin-top:2px">${esc(f.eventCity)}</div>` : ''}
        ${f.eventVenue ? `<div style="font-size:12px;color:#6b7280;margin-top:2px">${esc(f.eventVenue)}</div>` : ''}
        ${isTax ? `<div style="font-size:11.5px;color:#6b7280;margin-top:6px">Reverse charge: No</div>` : ''}
      </div>
    </div>

    <table style="width:100%;border-collapse:collapse;margin-bottom:18px">
      <thead><tr>
        <th style="${th}text-align:left">#</th><th style="${th}text-align:left">Description</th>
        <th style="${th}text-align:center">SAC</th><th style="${th}text-align:center">Qty</th>
        <th style="${th}text-align:right">Rate</th><th style="${th}text-align:right">Taxable value</th>
      </tr></thead><tbody>${rows}</tbody>
    </table>

    <div style="display:flex;justify-content:space-between;gap:24px;align-items:flex-start;margin-bottom:20px">
      <div style="flex:1;font-size:11.5px;color:#6b7280;line-height:1.6">
        <div style="font-weight:700;color:#374151">Amount in words</div>
        <div style="margin-bottom:10px">${rupeesInWords(t.total)}</div>
        ${biz.bank ? `<div style="font-weight:700;color:#374151">Payment details</div><div style="white-space:pre-wrap">${esc(biz.bank)}</div>` : ''}
      </div>
      <div style="width:280px">
        ${Number(f.discount) > 0 ? line('Discount', '− ' + money(Number(f.discount))) : ''}
        ${line('Taxable value', money(t.taxable))}
        ${rate > 0 ? taxLines : ''}
        ${t.roundOff ? line('Round off', (t.roundOff > 0 ? '+ ' : '− ') + money(Math.abs(t.roundOff))) : ''}
        ${line('Total', money(t.total), true)}
        ${adv > 0 ? line(isTax ? 'Advance received' : 'Advance to pay', money(adv), false, '#16a34a') : ''}
        ${adv > 0 ? line('Balance due', money(Math.max(0, t.balance)), true, t.balance > 0 ? '#dc2626' : '#16a34a') : ''}
      </div>
    </div>

    <div style="border-top:1px solid #e5e7eb;padding-top:12px;font-size:11px;color:#6b7280;white-space:pre-wrap;line-height:1.6"><b style="color:#374151">Terms</b>\n${esc(terms)}</div>

    <div style="display:flex;justify-content:space-between;align-items:flex-end;margin-top:28px">
      <div style="font-size:11px;color:#9ca3af">${f.agentName ? 'Booked by ' + esc(f.agentName) : ''}<br>Thank you for choosing ${esc(biz.legalName)}.</div>
      <div style="text-align:center;font-size:11px;color:#374151"><div style="height:38px"></div>For ${esc(biz.legalName)}<br><span style="color:#9ca3af">Authorised Signatory</span></div>
    </div>
  </div>
</div>
${opts.autoPrint ? '<script>window.onload=function(){window.print();};</script>' : ''}
</body></html>`;
}

// ── CSV for the CA / GST filing ─────────────────────────────────────────────
export function registerCsv(docs: SavedDoc[], bizState: string): string {
  const head = ['Date', 'Type', 'Number', 'Status', 'Client', 'Client GSTIN', 'Place of supply', 'SAC', 'Taxable value', 'CGST', 'SGST', 'IGST', 'Round off', 'Total', 'Advance', 'Reference'];
  const q = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const rows = docs.map(d => {
    const t = calcTotals(d.form, bizState);
    return [d.form.date, d.form.type === 'tax' ? 'Tax Invoice' : 'Proforma', d.form.no, d.status, d.form.clientName,
      d.form.clientGstin, d.form.placeOfSupply, d.form.sac, t.taxable, t.cgst, t.sgst, t.igst, t.roundOff, t.total,
      d.form.advance || 0, d.form.refNo].map(q).join(',');
  });
  return [head.map(q).join(','), ...rows].join('\n');
}
