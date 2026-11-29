'use client';
import { useState, useEffect, useMemo } from 'react';
import { LEADS_URL } from '@/lib/config';

const ADMIN_PIN = '12he2024';
const CITIES = ['All City','Delhi','Mumbai','Bangalore','Hyderabad','Pune','Chennai','Kolkata','Noida','Gurgaon','Faridabad','Ghaziabad','Thane','Lucknow','Ahmedabad'];

function cleanTs(ts: string) {
  if (!ts) return ts;
  return ts.replace(/\s*GMT[+-]\d{4}\s*\([^)]*\)/g, '').trim();
}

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
  amount?: string;
  vendorAmount?: string;
  profit?: string;
  advance?: string;
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
};

function getLeadsFromSheet(url: string): Promise<Lead[]> {
  return new Promise<Lead[]>((resolve) => {
    const cb = '_leadsCallback_' + Date.now();
    (window as any)[cb] = (data: { leads: Lead[] }) => {
      delete (window as any)[cb]; document.head.removeChild(script); resolve(data?.leads || []);
    };
    const script = document.createElement('script');
    script.src = `${url}?action=getLeads&callback=${cb}`;
    script.onerror = () => { delete (window as any)[cb]; resolve([]); };
    document.head.appendChild(script);
  });
}

function normStatus(s: string) {
  return (s || 'initiations').toLowerCase().replace(/[^a-z]/g, '');
}

function fmt(n: number) {
  return '₹' + n.toLocaleString('en-IN');
}

function fmtN(n: number) {
  return n.toLocaleString('en-IN');
}

// ─── Stat Card ────────────────────────────────────────────────────────────────
function StatCard({ label, value, sub, color }: { label: string; value: string; sub?: string; color: string }) {
  return (
    <div className={`rounded-xl p-4 border ${color} flex flex-col gap-1`}>
      <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">{label}</p>
      <p className="text-2xl font-black text-gray-900">{value}</p>
      {sub && <p className="text-xs text-gray-500">{sub}</p>}
    </div>
  );
}

// ─── Main ─────────────────────────────────────────────────────────────────────
export default function ClosureWrapper() {
  const [authed, setAuthed] = useState(false);
  const [pin, setPin] = useState('');
  const [err, setErr] = useState(false);

  if (!authed) return (
    <div className="min-h-screen bg-gray-900 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl p-8 w-full max-w-sm shadow-2xl text-center">
        <div className="text-5xl mb-3">📊</div>
        <h1 className="text-xl font-bold mb-1 text-gray-800">Closure Report</h1>
        <p className="text-sm text-gray-400 mb-6">12th Hour Events</p>
        <input type="password" placeholder="Enter PIN" value={pin}
          onChange={e => { setPin(e.target.value); setErr(false); }}
          onKeyDown={e => { if (e.key === 'Enter') { if (pin === ADMIN_PIN) setAuthed(true); else setErr(true); } }}
          className="w-full border-2 border-gray-200 rounded-xl px-4 py-3 text-center text-xl tracking-widest mb-3 focus:outline-none focus:border-orange-400" />
        {err && <p className="text-red-500 text-sm mb-2">Wrong PIN</p>}
        <button onClick={() => { if (pin === ADMIN_PIN) setAuthed(true); else setErr(true); }}
          className="w-full bg-orange-500 hover:bg-orange-600 text-white font-bold py-3 rounded-xl transition">
          Enter →
        </button>
      </div>
    </div>
  );
  return <ClosureReport />;
}

function ClosureReport() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [pageSize, setPageSize] = useState(50);

  // Filters
  const today = new Date();
  const firstOfMonth = new Date(today.getFullYear(), today.getMonth(), 1).toISOString().slice(0, 10);
  const lastOfMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).toISOString().slice(0, 10);

  const [filterCity, setFilterCity] = useState('All City');
  const [filterDateFrom, setFilterDateFrom] = useState(firstOfMonth);
  const [filterDateTo, setFilterDateTo] = useState(lastOfMonth);
  const [filterStatus, setFilterStatus] = useState('all');
  const [filterAgent, setFilterAgent] = useState('all');
  const [reportType, setReportType] = useState<'closure' | 'revenue' | 'leadwise'>('closure');

  // Sort
  const [sortKey, setSortKey] = useState<'revenue' | 'bookings' | 'leads' | 'conversion' | 'profit' | 'margin' | 'advance' | 'followups' | 'cancelled'>('bookings');
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');

  useEffect(() => {
    setLoading(true);
    getLeadsFromSheet(LEADS_URL).then(raw => {
      // Enrich: if GAS doesn't return financial fields, fall back to crmNotes JSON
      const data = raw.map(l => {
        if (l.amount || l.vendorAmount || l.profit) return l;
        if (l.crmNotes) {
          try {
            const parsed = JSON.parse(l.crmNotes);
            if (parsed && parsed.booked) {
              return {
                ...l,
                amount: parsed.amount ? String(parsed.amount) : l.amount,
                vendorAmount: parsed.vendorAmount ? String(parsed.vendorAmount) : l.vendorAmount,
                profit: parsed.profit ? String(parsed.profit) : l.profit,
                advance: parsed.advance ? String(parsed.advance) : l.advance,
              };
            }
          } catch { /* not JSON */ }
        }
        return l;
      });
      setLeads(data);
      setLoading(false);
    }).catch(() => { setError('Could not load data.'); setLoading(false); });
  }, []);

  // Parse a lead's timestamp to a date string YYYY-MM-DD
  function leadDate(l: Lead) {
    const d = new Date(cleanTs(l.timestamp || ''));
    if (isNaN(d.getTime())) return '';
    return d.toISOString().slice(0, 10);
  }

  // All agents from assignee field
  const allAgents = useMemo(() => {
    const s = new Set<string>();
    leads.forEach(l => { if (l.assignee) s.add(l.assignee); });
    return Array.from(s).sort();
  }, [leads]);

  // Apply date/city/status/agent filters
  const filteredLeads = useMemo(() => leads.filter(l => {
    const ld = leadDate(l);
    if (filterDateFrom && ld < filterDateFrom) return false;
    if (filterDateTo && ld > filterDateTo) return false;
    if (filterCity !== 'All City' && (l.city || '').toLowerCase() !== filterCity.toLowerCase()) return false;
    if (filterStatus !== 'all' && normStatus(l.status) !== filterStatus) return false;
    if (filterAgent !== 'all' && (l.assignee || '') !== filterAgent) return false;
    return true;
  }), [leads, filterDateFrom, filterDateTo, filterCity, filterStatus, filterAgent]);

  // ── Aggregate by agent ────────────────────────────────────────────────────────
  type AgentRow = {
    name: string;
    totalLeads: number;
    followups: number;
    cancelled: number;
    bookings: number;
    totalRevenue: number;
    totalVendor: number;
    totalProfit: number;
    totalAdvance: number;
    conversionRate: number;
    marginPct: number;
  };

  const agentRows: AgentRow[] = useMemo(() => {
    const map = new Map<string, AgentRow>();

    filteredLeads.forEach(l => {
      const agent = l.assignee || 'Unassigned';
      if (!map.has(agent)) {
        map.set(agent, {
          name: agent, totalLeads: 0, followups: 0, cancelled: 0, bookings: 0,
          totalRevenue: 0, totalVendor: 0, totalProfit: 0, totalAdvance: 0,
          conversionRate: 0, marginPct: 0,
        });
      }
      const row = map.get(agent)!;
      row.totalLeads++;
      const st = normStatus(l.status);
      if (st === 'followups')  row.followups++;
      if (st === 'cancelled')  row.cancelled++;
      if (st === 'booked') {
        row.bookings++;
        const amt = parseFloat(l.amount || '0') || 0;
        const vnd = parseFloat(l.vendorAmount || '0') || 0;
        const pft = parseFloat(l.profit || '0') || (amt - vnd);
        const adv = parseFloat(l.advance || '0') || 0;
        row.totalRevenue += amt;
        row.totalVendor += vnd;
        row.totalProfit += pft;
        row.totalAdvance += adv;
      }
    });

    return Array.from(map.values()).map(r => ({
      ...r,
      conversionRate: r.totalLeads > 0 ? Math.round((r.bookings / r.totalLeads) * 100) : 0,
      marginPct: r.totalRevenue > 0 ? Math.round((r.totalProfit / r.totalRevenue) * 100) : 0,
    }));
  }, [filteredLeads]);

  // Sort
  const sortedRows = useMemo(() => {
    return [...agentRows].sort((a, b) => {
      let va = 0, vb = 0;
      if (sortKey === 'revenue')    { va = a.totalRevenue; vb = b.totalRevenue; }
      if (sortKey === 'bookings')   { va = a.bookings; vb = b.bookings; }
      if (sortKey === 'leads')      { va = a.totalLeads; vb = b.totalLeads; }
      if (sortKey === 'conversion') { va = a.conversionRate; vb = b.conversionRate; }
      if (sortKey === 'profit')     { va = a.totalProfit; vb = b.totalProfit; }
      if (sortKey === 'margin')     { va = a.marginPct; vb = b.marginPct; }
      if (sortKey === 'advance')    { va = a.totalAdvance; vb = b.totalAdvance; }
      if (sortKey === 'followups')  { va = a.followups; vb = b.followups; }
      if (sortKey === 'cancelled')  { va = a.cancelled; vb = b.cancelled; }
      return sortDir === 'desc' ? vb - va : va - vb;
    });
  }, [agentRows, sortKey, sortDir]);

  // Search filter on table
  const displayedRows = useMemo(() => {
    if (!search) return sortedRows.slice(0, pageSize);
    const q = search.toLowerCase();
    return sortedRows.filter(r => r.name.toLowerCase().includes(q)).slice(0, pageSize);
  }, [sortedRows, search, pageSize]);

  // ── Totals ────────────────────────────────────────────────────────────────────
  const totals = useMemo(() => ({
    leads: filteredLeads.length,
    bookings: filteredLeads.filter(l => normStatus(l.status) === 'booked').length,
    revenue: agentRows.reduce((s, r) => s + r.totalRevenue, 0),
    vendor: agentRows.reduce((s, r) => s + r.totalVendor, 0),
    profit: agentRows.reduce((s, r) => s + r.totalProfit, 0),
    advance: agentRows.reduce((s, r) => s + r.totalAdvance, 0),
  }), [filteredLeads, agentRows]);

  const overallMargin = totals.revenue > 0 ? Math.round((totals.profit / totals.revenue) * 100) : 0;
  const overallConversion = totals.leads > 0 ? Math.round((totals.bookings / totals.leads) * 100) : 0;

  // Sort header helper
  const SortTh = ({ label, k }: { label: string; k: typeof sortKey }) => (
    <th className="px-3 py-3 text-left whitespace-nowrap cursor-pointer hover:text-orange-300 select-none"
      onClick={() => { if (sortKey === k) setSortDir(d => d === 'desc' ? 'asc' : 'desc'); else { setSortKey(k); setSortDir('desc'); } }}>
      {label} {sortKey === k ? (sortDir === 'desc' ? '↓' : '↑') : <span className="opacity-30">↕</span>}
    </th>
  );

  // ── Lead-wise detail view ─────────────────────────────────────────────────────
  const bookedLeads = useMemo(() =>
    filteredLeads.filter(l => normStatus(l.status) === 'booked')
      .sort((a, b) => {
        const ta = new Date(cleanTs(a.timestamp || '')).getTime() || 0;
        const tb = new Date(cleanTs(b.timestamp || '')).getTime() || 0;
        return tb - ta;
      }),
    [filteredLeads]
  );

  return (
    <div className="min-h-screen bg-gray-100">
      {/* Navbar */}
      <div className="bg-gray-900 text-white px-4 py-3 sticky top-0 z-20">
        <div className="max-w-screen-2xl mx-auto flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            <span className="font-bold text-orange-400 text-lg">12HE</span>
            <span className="text-gray-400 text-sm">Closure Report</span>
          </div>
          <div className="flex items-center gap-2 text-sm flex-wrap">
            <a href="/admin/leads" className="px-3 py-1.5 rounded-lg bg-gray-700 hover:bg-gray-600 transition font-medium">📋 Leads</a>
            <a href="/admin/dashboard" className="px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 transition font-bold">📈 Dashboard</a>
            <a href="/admin/analytics" className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 transition font-bold">📊 Analytics</a>
            <a href="/admin" className="px-3 py-1.5 rounded-lg bg-orange-500 hover:bg-orange-600 transition font-bold">⚙️ Admin</a>
          </div>
        </div>
      </div>

      <div className="max-w-screen-2xl mx-auto px-4 py-5 space-y-5">

        {/* Title + Report Type */}
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-xl font-black text-gray-800">Report For</h1>
          </div>
          <select value={reportType} onChange={e => setReportType(e.target.value as typeof reportType)}
            className="border-2 border-gray-300 rounded-xl px-4 py-2 font-semibold text-gray-700 bg-white focus:outline-none focus:border-orange-400 text-sm min-w-[200px]">
            <option value="closure">Closure Report</option>
            <option value="revenue">Revenue Report</option>
            <option value="leadwise">Lead-wise Bookings</option>
          </select>
        </div>

        {/* Filters */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4">
          <div className="flex flex-wrap gap-3 items-end">
            {/* City */}
            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide">City</label>
              <select value={filterCity} onChange={e => setFilterCity(e.target.value)}
                className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-orange-400 bg-white min-w-[140px]">
                {CITIES.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>

            {/* Date From */}
            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Date From</label>
              <input type="date" value={filterDateFrom} onChange={e => setFilterDateFrom(e.target.value)}
                className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-orange-400" />
            </div>

            {/* Date To */}
            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Date To</label>
              <input type="date" value={filterDateTo} onChange={e => setFilterDateTo(e.target.value)}
                className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-orange-400" />
            </div>

            {/* Status */}
            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Status</label>
              <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)}
                className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-orange-400 bg-white min-w-[140px]">
                <option value="all">All Status</option>
                <option value="initiations">Initiations</option>
                <option value="followups">Follow Ups</option>
                <option value="booked">✅ Booked</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>

            {/* Agent */}
            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Agent</label>
              <select value={filterAgent} onChange={e => setFilterAgent(e.target.value)}
                className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-orange-400 bg-white min-w-[140px]">
                <option value="all">All Agents</option>
                {allAgents.map(a => <option key={a} value={a}>{a}</option>)}
              </select>
            </div>

            {/* Clear */}
            <button onClick={() => { setFilterCity('All City'); setFilterDateFrom(firstOfMonth); setFilterDateTo(lastOfMonth); setFilterStatus('all'); setFilterAgent('all'); }}
              className="text-xs text-orange-500 border border-orange-200 px-3 py-2 rounded-lg hover:bg-orange-50 transition font-medium mt-auto">
              🔄 Reset
            </button>
          </div>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <StatCard label="Total Leads" value={fmtN(totals.leads)} color="bg-blue-50 border-blue-200" />
          <StatCard label="Bookings" value={fmtN(totals.bookings)} color="bg-green-50 border-green-200" />
          <StatCard label="Conversion" value={`${overallConversion}%`} color="bg-teal-50 border-teal-200" />
          <StatCard label="Total Revenue" value={fmt(totals.revenue)} color="bg-orange-50 border-orange-200" />
          <StatCard label="Vendor Cost" value={fmt(totals.vendor)} color="bg-purple-50 border-purple-200" />
          <StatCard label="Net Profit" value={fmt(totals.profit)} sub={`${overallMargin}% margin`} color="bg-emerald-50 border-emerald-200" />
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-20 text-gray-400">
            <div className="w-8 h-8 border-2 border-orange-400 border-t-transparent rounded-full animate-spin mb-3" />
            <p className="text-sm">Loading report…</p>
          </div>
        ) : error ? (
          <div className="text-center py-16">
            <p className="text-4xl mb-3">⚠️</p>
            <p className="text-red-500 font-semibold">{error}</p>
          </div>
        ) : reportType === 'leadwise' ? (
          /* ── Lead-wise bookings table ─────────────────────────────────────── */
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between gap-3 flex-wrap bg-gray-50">
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-gray-700">Lead-wise Bookings</span>
                <span className="text-xs text-gray-400">({bookedLeads.length} records)</span>
              </div>
              <input value={search} onChange={e => setSearch(e.target.value)}
                placeholder="Search name, phone, city…"
                className="border border-gray-200 rounded-lg px-3 py-1.5 text-sm outline-none focus:border-orange-400 w-52" />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="bg-gray-800 text-white text-xs font-semibold uppercase tracking-wide">
                    <th className="px-3 py-3 text-left">#</th>
                    <th className="px-3 py-3 text-left">Customer</th>
                    <th className="px-3 py-3 text-left">City</th>
                    <th className="px-3 py-3 text-left">Agent</th>
                    <th className="px-3 py-3 text-left">Party Date</th>
                    <th className="px-3 py-3 text-left">Occasion</th>
                    <th className="px-3 py-3 text-right">Revenue</th>
                    <th className="px-3 py-3 text-right">Vendor</th>
                    <th className="px-3 py-3 text-right">Profit</th>
                    <th className="px-3 py-3 text-right">Advance</th>
                    <th className="px-3 py-3 text-right">Margin</th>
                  </tr>
                </thead>
                <tbody>
                  {bookedLeads.filter(l => !search || l.name?.toLowerCase().includes(search.toLowerCase()) || l.phone?.includes(search) || l.city?.toLowerCase().includes(search.toLowerCase())).slice(0, pageSize).map((l, i) => {
                    const amt = parseFloat(l.amount || '0') || 0;
                    const vnd = parseFloat(l.vendorAmount || '0') || 0;
                    const pft = parseFloat(l.profit || '0') || (amt - vnd);
                    const adv = parseFloat(l.advance || '0') || 0;
                    const mg = amt > 0 ? Math.round((pft / amt) * 100) : 0;
                    return (
                      <tr key={l.row} className={`border-b border-gray-100 ${i % 2 === 0 ? 'bg-white' : 'bg-gray-50'} hover:bg-green-50`}>
                        <td className="px-3 py-2.5 text-xs text-gray-400 font-mono">{i + 1}</td>
                        <td className="px-3 py-2.5">
                          <p className="font-bold text-gray-800 text-xs">{l.name || '—'}</p>
                          <p className="text-[10px] text-gray-500 font-mono">{l.phone}</p>
                        </td>
                        <td className="px-3 py-2.5 text-xs text-gray-600">{l.city || '—'}</td>
                        <td className="px-3 py-2.5">
                          <span className="text-xs font-semibold bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full">{l.assignee || '—'}</span>
                        </td>
                        <td className="px-3 py-2.5 text-xs text-gray-600 whitespace-nowrap">{l.date || '—'}</td>
                        <td className="px-3 py-2.5 text-xs text-gray-600">{l.product || '—'}</td>
                        <td className="px-3 py-2.5 text-right font-bold text-gray-800 text-xs">{amt > 0 ? fmt(amt) : '—'}</td>
                        <td className="px-3 py-2.5 text-right text-xs text-gray-500">{vnd > 0 ? fmt(vnd) : '—'}</td>
                        <td className="px-3 py-2.5 text-right font-bold text-green-700 text-xs">{pft > 0 ? fmt(pft) : '—'}</td>
                        <td className="px-3 py-2.5 text-right text-xs text-blue-700">{adv > 0 ? fmt(adv) : '—'}</td>
                        <td className="px-3 py-2.5 text-right">
                          <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${mg >= 30 ? 'bg-green-100 text-green-700' : mg >= 15 ? 'bg-yellow-100 text-yellow-700' : 'bg-red-100 text-red-700'}`}>
                            {mg}%
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                  {bookedLeads.length === 0 && (
                    <tr><td colSpan={11} className="text-center py-16 text-gray-400">
                      <p className="text-3xl mb-2">📭</p>
                      <p>No booked leads in this period</p>
                    </td></tr>
                  )}
                </tbody>
                {bookedLeads.length > 0 && (
                  <tfoot>
                    <tr className="bg-gray-800 text-white font-bold text-xs">
                      <td colSpan={6} className="px-3 py-3 text-right">Total</td>
                      <td className="px-3 py-3 text-right">{fmt(totals.revenue)}</td>
                      <td className="px-3 py-3 text-right">{fmt(totals.vendor)}</td>
                      <td className="px-3 py-3 text-right text-green-300">{fmt(totals.profit)}</td>
                      <td className="px-3 py-3 text-right">{fmt(totals.advance)}</td>
                      <td className="px-3 py-3 text-right">{overallMargin}%</td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        ) : (
          /* ── Agent performance table (Closure / Revenue) ─────────────────── */
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between gap-3 flex-wrap bg-gray-50">
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-gray-700">
                  {reportType === 'closure' ? 'Closure Report' : 'Revenue Report'}
                </span>
                <span className="text-xs text-gray-400">(Show</span>
                <select value={pageSize} onChange={e => setPageSize(Number(e.target.value))}
                  className="border border-gray-200 rounded-lg px-2 py-0.5 text-xs outline-none focus:border-orange-400 bg-white">
                  {[10, 25, 50, 100].map(n => <option key={n} value={n}>{n}</option>)}
                </select>
                <span className="text-xs text-gray-400">entries)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-sm text-gray-500">Search:</span>
                <input value={search} onChange={e => setSearch(e.target.value)}
                  placeholder="Agent name…"
                  className="border border-gray-200 rounded-lg px-3 py-1.5 text-sm outline-none focus:border-orange-400 w-44" />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="bg-gray-800 text-white text-xs font-semibold uppercase tracking-wide">
                    <th className="px-3 py-3 text-left whitespace-nowrap">Executive</th>
                    <SortTh label="Total Revenue" k="revenue" />
                    <SortTh label="Vendor Cost" k="profit" />
                    <SortTh label="Net Profit" k="profit" />
                    <SortTh label="Advance" k="advance" />
                    <SortTh label="Margin %" k="margin" />
                    <SortTh label="No Of Leads" k="leads" />
                    <SortTh label="Follow Ups" k="followups" />
                    <SortTh label="No Of Bookings" k="bookings" />
                    <SortTh label="Cancelled" k="cancelled" />
                    <SortTh label="Conversion %" k="conversion" />
                  </tr>
                </thead>
                <tbody>
                  {displayedRows.map((row, i) => (
                    <tr key={row.name} className={`border-b border-gray-100 hover:bg-orange-50 ${i % 2 === 0 ? 'bg-white' : 'bg-gray-50'}`}>
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-full bg-orange-100 flex items-center justify-center text-xs font-black text-orange-600">
                            {row.name[0]?.toUpperCase() || '?'}
                          </div>
                          <span className="font-semibold text-gray-800 text-xs">{row.name}</span>
                        </div>
                      </td>
                      <td className="px-3 py-3 font-bold text-gray-800 text-xs">{row.totalRevenue > 0 ? fmt(row.totalRevenue) : '—'}</td>
                      <td className="px-3 py-3 text-xs text-gray-500">{row.totalVendor > 0 ? fmt(row.totalVendor) : '—'}</td>
                      <td className="px-3 py-3 text-xs font-bold text-green-700">{row.totalProfit > 0 ? fmt(row.totalProfit) : '—'}</td>
                      <td className="px-3 py-3 text-xs text-blue-700 font-semibold">{row.totalAdvance > 0 ? fmt(row.totalAdvance) : '—'}</td>
                      <td className="px-3 py-3 text-xs">
                        <span className={`font-bold px-2 py-0.5 rounded-full ${
                          row.marginPct >= 30 ? 'bg-green-100 text-green-700' :
                          row.marginPct >= 15 ? 'bg-yellow-100 text-yellow-700' :
                          row.marginPct > 0 ? 'bg-red-100 text-red-700' : 'text-gray-400'
                        }`}>
                          {row.marginPct > 0 ? `${row.marginPct}%` : '—'}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-xs text-gray-600 font-semibold">{row.totalLeads}</td>
                      <td className="px-3 py-3 text-xs">
                        <span className="font-semibold text-blue-600">{row.followups > 0 ? row.followups : '—'}</span>
                      </td>
                      <td className="px-3 py-3 text-xs">
                        <span className="font-bold text-gray-800">{row.bookings > 0 ? row.bookings : '—'}</span>
                        {row.bookings > 0 && <span className="ml-1 text-[10px] text-green-600">✅</span>}
                      </td>
                      <td className="px-3 py-3 text-xs">
                        <span className={`font-semibold ${row.cancelled > 0 ? 'text-red-600' : 'text-gray-300'}`}>
                          {row.cancelled > 0 ? row.cancelled : '—'}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-xs">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 bg-gray-200 rounded-full h-1.5 max-w-[50px]">
                            <div className="bg-orange-500 h-1.5 rounded-full"
                              style={{ width: `${Math.min(row.conversionRate, 100)}%` }} />
                          </div>
                          <span className="font-bold text-gray-700">{row.conversionRate}%</span>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {displayedRows.length === 0 && (
                    <tr><td colSpan={11} className="text-center py-16 text-gray-400">
                      <p className="text-3xl mb-2">📭</p>
                      <p>No data found</p>
                    </td></tr>
                  )}
                </tbody>
                {displayedRows.length > 0 && (
                  <tfoot>
                    <tr className="bg-gray-800 text-white font-bold text-xs">
                      <td className="px-3 py-3">Total</td>
                      <td className="px-3 py-3">{fmt(totals.revenue)}</td>
                      <td className="px-3 py-3">{fmt(totals.vendor)}</td>
                      <td className="px-3 py-3 text-green-300">{fmt(totals.profit)}</td>
                      <td className="px-3 py-3">{fmt(totals.advance)}</td>
                      <td className="px-3 py-3">{overallMargin}%</td>
                      <td className="px-3 py-3">{totals.leads}</td>
                      <td className="px-3 py-3">{agentRows.reduce((s, r) => s + r.followups, 0)}</td>
                      <td className="px-3 py-3">{totals.bookings}</td>
                      <td className="px-3 py-3">{agentRows.reduce((s, r) => s + r.cancelled, 0)}</td>
                      <td className="px-3 py-3">{overallConversion}%</td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>

            <div className="px-4 py-3 border-t border-gray-100 bg-gray-50">
              <p className="text-xs text-gray-500">
                Showing {displayedRows.length} of {sortedRows.length} agents
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
