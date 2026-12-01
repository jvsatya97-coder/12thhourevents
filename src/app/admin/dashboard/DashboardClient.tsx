'use client';
import { useState, useEffect, useMemo } from 'react';
import { LEADS_URL } from '@/lib/config';

const ADMIN_PIN = '12he2024';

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
  cancelReason?: string;
};

function getLeadsFromSheet(url: string): Promise<Lead[]> {
  return new Promise<Lead[]>((resolve) => {
    const cb = '_dashLeads_' + Date.now();
    (window as any)[cb] = (data: { leads: Lead[] }) => {
      delete (window as any)[cb]; document.head.removeChild(script); resolve(data?.leads || []);
    };
    const script = document.createElement('script');
    script.src = `${url}?action=getLeads&callback=${cb}&t=${Date.now()}`;
    script.onerror = () => { delete (window as any)[cb]; resolve([]); };
    document.head.appendChild(script);
  });
}

function normStatus(s: string) {
  const v = (s || '').toLowerCase().replace(/[^a-z]/g, '');
  if (!v || v === 'new') return 'initiations';
  return v;
}

function parseSource(source: string) {
  const s = (source || '').toLowerCase();
  if (s === 'soft-capture') return 'soft-capture';
  if (s.includes('google') || s.includes('cpc') || s.includes('gclid')) return 'google';
  if (s.includes('whatsapp') || s === 'enquiry') return 'whatsapp';
  if (s.includes('social') || s.includes('instagram') || s.includes('facebook') || s.includes('meta')) return 'social';
  if (s === 'website' || s === 'direct') return 'direct';
  return 'other';
}

function fmt(n: number) { return n.toLocaleString('en-IN'); }
function fmtRs(n: number) { return '₹' + n.toLocaleString('en-IN'); }

const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];

// ── Stat tile ─────────────────────────────────────────────────────────────────
function Tile({ icon, label, value, sub, bg, text }: {
  icon: string; label: string; value: string; sub?: string;
  bg?: string; text?: string;
}) {
  return (
    <div className={`rounded-2xl p-4 shadow-sm border ${bg || 'bg-white border-gray-100'}`}>
      <div className="flex items-start justify-between">
        <p className={`text-xs font-semibold uppercase tracking-wide ${text ? text.replace('text-', 'text-') + '/70' : 'text-gray-400'}`}>{label}</p>
        <span className="text-2xl">{icon}</span>
      </div>
      <p className={`text-3xl font-extrabold mt-1 ${text || 'text-gray-800'}`}>{value}</p>
      {sub && <p className={`text-xs mt-1 ${text ? text + '/70' : 'text-gray-400'}`}>{sub}</p>}
    </div>
  );
}

// ── Mini bar chart ────────────────────────────────────────────────────────────
function MiniBar({ data, color }: { data: { label: string; value: number }[]; color: string }) {
  const max = Math.max(...data.map(d => d.value), 1);
  return (
    <div className="flex items-end gap-1 h-16">
      {data.map(d => (
        <div key={d.label} className="flex flex-col items-center gap-1 flex-1 min-w-0">
          <div className="w-full rounded-t-sm" style={{ height: `${Math.round((d.value / max) * 48)}px`, background: color, minHeight: d.value > 0 ? 4 : 0 }} />
          <span className="text-[9px] text-gray-400 truncate w-full text-center">{d.label}</span>
        </div>
      ))}
    </div>
  );
}

// ── Today's summary ───────────────────────────────────────────────────────────
function TodaySummary({ leads }: { leads: Lead[] }) {
  const today = new Date().toISOString().slice(0, 10);
  const todayLeads = leads.filter(l => {
    const ts = cleanTs(l.timestamp || '');
    if (!ts) return false;
    return new Date(ts).toISOString().slice(0, 10) === today;
  });
  if (todayLeads.length === 0) return (
    <div className="bg-orange-50 border border-orange-100 rounded-2xl p-4 text-center">
      <p className="text-3xl mb-1">☀️</p>
      <p className="font-bold text-orange-700">No leads today yet</p>
      <p className="text-xs text-orange-500 mt-1">New leads will appear here as they come in</p>
    </div>
  );
  return (
    <div className="bg-orange-50 border border-orange-200 rounded-2xl p-4">
      <p className="text-xs font-bold text-orange-600 uppercase mb-3">☀️ Today — {new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}</p>
      <div className="space-y-2">
        {todayLeads.slice(0, 5).map(l => (
          <div key={l.row} className="flex items-center justify-between bg-white rounded-xl px-3 py-2 shadow-sm">
            <div>
              <p className="text-sm font-bold text-gray-800">{l.name || '—'}</p>
              <p className="text-xs text-gray-500">{l.product || l.city || '—'}</p>
            </div>
            <div className="text-right">
              <p className="text-xs font-mono text-gray-500">{l.phone}</p>
              <span className="text-[10px] font-bold text-orange-600 bg-orange-100 px-1.5 py-0.5 rounded-full">{normStatus(l.status)}</span>
            </div>
          </div>
        ))}
        {todayLeads.length > 5 && (
          <p className="text-xs text-center text-orange-500 font-semibold">+{todayLeads.length - 5} more today</p>
        )}
      </div>
    </div>
  );
}

// ── Main Dashboard ────────────────────────────────────────────────────────────
function Dashboard() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);

  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [period, setPeriod] = useState<'month' | 'all'>('month');

  useEffect(() => {
    getLeadsFromSheet(LEADS_URL)
      .then(data => { setLeads(data); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  // Auto-refresh every 30s
  useEffect(() => {
    const id = setInterval(() => {
      getLeadsFromSheet(LEADS_URL).then(data => setLeads(data)).catch(() => {});
    }, 30000);
    return () => clearInterval(id);
  }, []);

  const filtered = useMemo(() => {
    if (period === 'all') return leads;
    return leads.filter(l => {
      const ts = cleanTs(l.timestamp || '');
      if (!ts) return false;
      const d = new Date(ts);
      return d.getFullYear() === year && d.getMonth() + 1 === month;
    });
  }, [leads, period, year, month]);

  // Compute stats
  const stats = useMemo(() => {
    const total = filtered.length;
    const initiations = filtered.filter(l => normStatus(l.status) === 'initiations').length;
    const followups = filtered.filter(l => normStatus(l.status) === 'followups').length;
    const cancelled = filtered.filter(l => normStatus(l.status) === 'cancelled').length;
    // "booked" = only leads with status explicitly set to 'booked'
    const booked = filtered.filter(l => normStatus(l.status) === 'booked').length;

    // Revenue — always merge from crmNotes JSON backup (same fix as LeadsClient/ClosureClient)
    // so second-time edits that only update crmNotes are still reflected here
    let totalAmount = 0;
    let totalVendor = 0;
    filtered.forEach(l => {
      let amount = l.amount || '';
      let vendorAmount = l.vendorAmount || '';
      if (l.crmNotes) {
        try {
          const parsed = JSON.parse(l.crmNotes);
          if (parsed && parsed.booked) {
            if (!amount && parsed.amount) amount = String(parsed.amount);
            if (!vendorAmount && parsed.vendorAmount) vendorAmount = String(parsed.vendorAmount);
            // Also use parsed values if they are larger (more up-to-date edit)
            const sheetA = Number((amount).replace(/[^0-9.]/g, '')) || 0;
            const jsonA = Number(String(parsed.amount || '').replace(/[^0-9.]/g, '')) || 0;
            if (jsonA > sheetA) amount = String(parsed.amount);
            const sheetV = Number((vendorAmount).replace(/[^0-9.]/g, '')) || 0;
            const jsonV = Number(String(parsed.vendorAmount || '').replace(/[^0-9.]/g, '')) || 0;
            if (jsonV > sheetV) vendorAmount = String(parsed.vendorAmount);
          }
        } catch { /* not JSON */ }
      }
      const a = Number((amount).replace(/[^0-9.]/g, '')) || 0;
      const v = Number((vendorAmount).replace(/[^0-9.]/g, '')) || 0;
      totalAmount += a;
      totalVendor += v;
    });
    const profit = totalAmount - totalVendor;

    // Source breakdown
    const bySource: Record<string, number> = {};
    filtered.forEach(l => { const src = parseSource(l.source); bySource[src] = (bySource[src] || 0) + 1; });

    // By city
    const byCity: Record<string, number> = {};
    filtered.forEach(l => { if (l.city) byCity[l.city] = (byCity[l.city] || 0) + 1; });
    const topCities = Object.entries(byCity).sort((a, b) => b[1] - a[1]).slice(0, 6);

    // By agent
    const byAgent: Record<string, number> = {};
    filtered.forEach(l => { if (l.assignee) byAgent[l.assignee] = (byAgent[l.assignee] || 0) + 1; });

    // Follow-ups due today
    const todayStr = new Date().toISOString().slice(0, 10);
    const followupsDueToday = leads.filter(l => l.followup && l.followup.slice(0, 10) === todayStr).length;
    const followupOverdue = leads.filter(l => {
      if (!l.followup) return false;
      return new Date(l.followup).getTime() < new Date(todayStr).getTime() && normStatus(l.status) !== 'cancelled';
    }).length;

    // Last 7 days trend
    const last7: { label: string; value: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(); d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const count = leads.filter(l => {
        const ts = cleanTs(l.timestamp || '');
        return ts && new Date(ts).toISOString().slice(0, 10) === key;
      }).length;
      last7.push({ label: d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }), value: count });
    }

    // Cancel reasons
    const cancelReasons: Record<string, number> = {};
    filtered.filter(l => normStatus(l.status) === 'cancelled').forEach(l => {
      const r = l.cancelReason || 'Unknown';
      cancelReasons[r] = (cancelReasons[r] || 0) + 1;
    });

    // Conversion rate
    const convRate = total > 0 ? ((booked / total) * 100).toFixed(1) : '0.0';
    const cancelRate = total > 0 ? ((cancelled / total) * 100).toFixed(1) : '0.0';

    return {
      total, initiations, followups, cancelled, booked,
      totalAmount, totalVendor, profit,
      bySource, topCities, byAgent,
      followupsDueToday, followupOverdue,
      last7, cancelReasons,
      convRate, cancelRate,
    };
  }, [filtered, leads]);

  const periodLabel = period === 'all' ? 'All time' : `${MONTHS[month - 1]} ${year}`;

  return (
    <div className="min-h-screen bg-gray-100 pb-20">
      {/* Top navbar */}
      <div className="bg-gray-900 text-white px-4 py-3 sticky top-0 z-20">
        <div className="max-w-screen-2xl mx-auto flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            <span className="font-bold text-orange-400 text-lg">12HE</span>
            <span className="text-gray-400 text-sm">Dashboard</span>
          </div>
          <div className="flex items-center gap-2 text-sm flex-wrap">
            <a href="/admin/leads" className="px-3 py-1.5 rounded-lg bg-gray-700 hover:bg-gray-600 transition font-medium">📋 Leads CRM</a>
            <a href="/admin/analytics" className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 transition font-bold">📊 Analytics</a>
            <a href="/admin" className="px-3 py-1.5 rounded-lg bg-orange-500 hover:bg-orange-600 transition font-bold">⚙️ Admin</a>
          </div>
        </div>
      </div>

      {/* Period selector */}
      <div className="bg-white border-b border-gray-200 px-4 py-3">
        <div className="max-w-screen-2xl mx-auto flex flex-wrap items-center gap-3">
          <div className="flex rounded-xl overflow-hidden border border-gray-200">
            <button onClick={() => setPeriod('month')}
              className={`px-4 py-2 text-sm font-semibold transition ${period === 'month' ? 'bg-orange-500 text-white' : 'bg-white text-gray-500 hover:bg-gray-50'}`}>
              Monthly
            </button>
            <button onClick={() => setPeriod('all')}
              className={`px-4 py-2 text-sm font-semibold transition ${period === 'all' ? 'bg-orange-500 text-white' : 'bg-white text-gray-500 hover:bg-gray-50'}`}>
              All Time
            </button>
          </div>
          {period === 'month' && (
            <>
              <select value={month} onChange={e => setMonth(Number(e.target.value))}
                className="border border-gray-200 rounded-xl px-3 py-2 text-sm font-semibold outline-none focus:border-orange-400 bg-white">
                {MONTHS.map((m, i) => <option key={i} value={i + 1}>{m}</option>)}
              </select>
              <select value={year} onChange={e => setYear(Number(e.target.value))}
                className="border border-gray-200 rounded-xl px-3 py-2 text-sm font-semibold outline-none focus:border-orange-400 bg-white">
                {[2025, 2026, 2027].map(y => <option key={y} value={y}>{y}</option>)}
              </select>
            </>
          )}
          <span className="text-xs text-gray-400 ml-auto">{periodLabel} · {fmt(stats.total)} leads total</span>
        </div>
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-32 text-gray-400">
          <div className="w-10 h-10 border-2 border-orange-400 border-t-transparent rounded-full animate-spin mb-4" />
          <p>Loading dashboard…</p>
        </div>
      ) : (
        <div className="max-w-screen-2xl mx-auto px-4 py-5 space-y-5">

          {/* KPI tiles row 1 — Lead pipeline */}
          <div>
            <p className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">📋 Lead Pipeline</p>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <Tile icon="📋" label="Total Leads" value={fmt(stats.total)} sub={periodLabel} bg="bg-white border-gray-100" text="text-gray-800" />
              <Tile icon="🟡" label="Initiations" value={fmt(stats.initiations)} sub={`${stats.total > 0 ? Math.round(stats.initiations / stats.total * 100) : 0}% of total`} bg="bg-yellow-50 border-yellow-100" text="text-yellow-700" />
              <Tile icon="🔵" label="Follow Ups" value={fmt(stats.followups)} sub={`${stats.total > 0 ? Math.round(stats.followups / stats.total * 100) : 0}% of total`} bg="bg-blue-50 border-blue-100" text="text-blue-700" />
              <Tile icon="🔴" label="Cancelled" value={fmt(stats.cancelled)} sub={`${stats.cancelRate}% cancel rate`} bg="bg-red-50 border-red-100" text="text-red-600" />
            </div>
          </div>

          {/* KPI tiles row 2 — Bookings + Revenue */}
          <div>
            <p className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">💰 Revenue & Bookings</p>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <Tile icon="✅" label="Bookings" value={fmt(stats.booked)} sub={`${stats.convRate}% conv. rate`} bg="bg-green-50 border-green-100" text="text-green-700" />
              <Tile icon="💰" label="Total Revenue" value={stats.totalAmount > 0 ? fmtRs(stats.totalAmount) : '—'} sub="From amount field" bg="bg-emerald-50 border-emerald-100" text="text-emerald-700" />
              <Tile icon="🏭" label="Vendor Amount" value={stats.totalVendor > 0 ? fmtRs(stats.totalVendor) : '—'} sub="Paid to vendors" bg="bg-orange-50 border-orange-100" text="text-orange-600" />
              <Tile icon="💚" label="Profit" value={stats.profit > 0 ? fmtRs(stats.profit) : '—'} sub="Revenue − Vendor" bg={stats.profit > 0 ? 'bg-green-100 border-green-200' : 'bg-gray-50 border-gray-100'} text={stats.profit > 0 ? 'text-green-800' : 'text-gray-500'} />
            </div>
          </div>

          {/* Follow-up alerts + Today */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {/* Follow-up due today */}
            <div className={`rounded-2xl p-4 border shadow-sm ${stats.followupsDueToday > 0 ? 'bg-blue-50 border-blue-200' : 'bg-white border-gray-100'}`}>
              <p className="text-xs font-bold text-gray-500 uppercase mb-2">📅 Follow-Ups Due Today</p>
              <p className={`text-4xl font-extrabold ${stats.followupsDueToday > 0 ? 'text-blue-700' : 'text-gray-400'}`}>{fmt(stats.followupsDueToday)}</p>
              {stats.followupsDueToday > 0 && (
                <a href="/admin/leads" className="text-xs text-blue-600 font-semibold mt-1 inline-block hover:underline">View in CRM →</a>
              )}
            </div>

            {/* Overdue follow-ups */}
            <div className={`rounded-2xl p-4 border shadow-sm ${stats.followupOverdue > 0 ? 'bg-red-50 border-red-200' : 'bg-white border-gray-100'}`}>
              <p className="text-xs font-bold text-gray-500 uppercase mb-2">⚠️ Overdue Follow-Ups</p>
              <p className={`text-4xl font-extrabold ${stats.followupOverdue > 0 ? 'text-red-600' : 'text-gray-400'}`}>{fmt(stats.followupOverdue)}</p>
              {stats.followupOverdue > 0 && (
                <p className="text-xs text-red-500 mt-1">Leads past follow-up date</p>
              )}
            </div>

            {/* Soft-capture stats */}
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 shadow-sm">
              <p className="text-xs font-bold text-gray-500 uppercase mb-2">👆 Soft Captures</p>
              <p className="text-4xl font-extrabold text-amber-700">{fmt(stats.bySource['soft-capture'] || 0)}</p>
              <p className="text-xs text-amber-600 mt-1">Entered phone, didn't book</p>
            </div>
          </div>

          {/* Last 7 days + Today's leads */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* 7-day trend */}
            <div className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100">
              <p className="text-xs font-bold text-gray-500 uppercase mb-3">📈 Last 7 Days — Lead Volume</p>
              <MiniBar data={stats.last7} color="#f97316" />
              <div className="mt-3 flex items-center justify-between text-xs text-gray-400">
                <span>Total: <span className="font-bold text-gray-700">{fmt(stats.last7.reduce((s, d) => s + d.value, 0))}</span> leads</span>
                <span>Avg/day: <span className="font-bold text-gray-700">{(stats.last7.reduce((s, d) => s + d.value, 0) / 7).toFixed(1)}</span></span>
              </div>
            </div>

            {/* Today's leads */}
            <TodaySummary leads={leads} />
          </div>

          {/* Source breakdown + City breakdown */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Lead sources */}
            <div className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100">
              <p className="text-xs font-bold text-gray-500 uppercase mb-3">📡 Lead Sources</p>
              {[
                { key: 'google', label: '🔍 Google Ads', color: 'bg-blue-500', textColor: 'text-blue-700', light: 'bg-blue-50' },
                { key: 'whatsapp', label: '💬 WhatsApp', color: 'bg-green-500', textColor: 'text-green-700', light: 'bg-green-50' },
                { key: 'direct', label: '🌐 Direct / Website', color: 'bg-orange-500', textColor: 'text-orange-700', light: 'bg-orange-50' },
                { key: 'social', label: '📱 Social Media', color: 'bg-pink-500', textColor: 'text-pink-700', light: 'bg-pink-50' },
                { key: 'soft-capture', label: '👆 Soft Capture', color: 'bg-amber-500', textColor: 'text-amber-700', light: 'bg-amber-50' },
                { key: 'other', label: '📌 Other', color: 'bg-gray-400', textColor: 'text-gray-600', light: 'bg-gray-50' },
              ].map(src => {
                const count = stats.bySource[src.key] || 0;
                const pct = stats.total > 0 ? Math.round(count / stats.total * 100) : 0;
                return (
                  <div key={src.key} className="flex items-center gap-3 mb-2">
                    <span className="text-xs font-semibold text-gray-600 w-32 truncate">{src.label}</span>
                    <div className="flex-1 bg-gray-100 rounded-full h-2">
                      <div className={`h-2 rounded-full ${src.color}`} style={{ width: `${pct}%` }} />
                    </div>
                    <span className={`text-xs font-bold w-10 text-right ${src.textColor}`}>{count}</span>
                    <span className="text-xs text-gray-400 w-8 text-right">{pct}%</span>
                  </div>
                );
              })}
            </div>

            {/* City breakdown */}
            <div className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100">
              <p className="text-xs font-bold text-gray-500 uppercase mb-3">📍 Top Cities</p>
              {stats.topCities.length === 0 ? (
                <p className="text-sm text-gray-400 text-center py-8">No city data</p>
              ) : stats.topCities.map(([city, count]) => {
                const pct = stats.total > 0 ? Math.round(count / stats.total * 100) : 0;
                return (
                  <div key={city} className="flex items-center gap-3 mb-2">
                    <span className="text-xs font-semibold text-gray-700 w-24 truncate">{city}</span>
                    <div className="flex-1 bg-gray-100 rounded-full h-2">
                      <div className="h-2 rounded-full bg-orange-400" style={{ width: `${pct}%` }} />
                    </div>
                    <span className="text-xs font-bold text-orange-600 w-10 text-right">{count}</span>
                    <span className="text-xs text-gray-400 w-8 text-right">{pct}%</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Agent performance + Cancel reasons */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Agent leaderboard */}
            <div className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100">
              <p className="text-xs font-bold text-gray-500 uppercase mb-3">👥 Agent Performance</p>
              {Object.keys(stats.byAgent).length === 0 ? (
                <p className="text-sm text-gray-400 text-center py-8">No agent assignments yet</p>
              ) : Object.entries(stats.byAgent).sort((a, b) => b[1] - a[1]).map(([agent, count], i) => {
                const pct = stats.total > 0 ? Math.round(count / stats.total * 100) : 0;
                const medals = ['🥇', '🥈', '🥉'];
                return (
                  <div key={agent} className="flex items-center gap-3 mb-2">
                    <span className="text-sm">{medals[i] || '•'}</span>
                    <span className="text-xs font-semibold text-gray-700 flex-1 truncate">{agent}</span>
                    <div className="w-20 bg-gray-100 rounded-full h-2">
                      <div className="h-2 rounded-full bg-purple-500" style={{ width: `${pct}%` }} />
                    </div>
                    <span className="text-xs font-bold text-purple-600 w-8 text-right">{count}</span>
                  </div>
                );
              })}
            </div>

            {/* Cancellation breakdown */}
            <div className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100">
              <p className="text-xs font-bold text-gray-500 uppercase mb-3">❌ Cancel Reasons</p>
              {Object.keys(stats.cancelReasons).length === 0 ? (
                <p className="text-sm text-gray-400 text-center py-8">No cancellations</p>
              ) : Object.entries(stats.cancelReasons).sort((a, b) => b[1] - a[1]).map(([reason, count]) => {
                const pct = stats.cancelled > 0 ? Math.round(count / stats.cancelled * 100) : 0;
                return (
                  <div key={reason} className="flex items-center gap-3 mb-2">
                    <span className="text-xs font-semibold text-gray-700 flex-1 truncate">{reason}</span>
                    <div className="w-20 bg-gray-100 rounded-full h-2">
                      <div className="h-2 rounded-full bg-red-400" style={{ width: `${pct}%` }} />
                    </div>
                    <span className="text-xs font-bold text-red-500 w-8 text-right">{count}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Revenue note */}
          {stats.totalAmount === 0 && (
            <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4">
              <p className="text-sm font-bold text-blue-700 mb-1">💡 Revenue Tracking</p>
              <p className="text-xs text-blue-600">
                Revenue, vendor amount and profit will appear here once you start entering amounts when creating leads manually (➕ Create Lead).
                The Google Sheet needs <code className="bg-white px-1 rounded">amount</code> and <code className="bg-white px-1 rounded">vendorAmount</code> columns to track these.
              </p>
            </div>
          )}

        </div>
      )}
    </div>
  );
}

// ── PIN gate ──────────────────────────────────────────────────────────────────
export default function DashboardWrapper() {
  const [authed, setAuthed] = useState(() => {
    try { return sessionStorage.getItem('12he_crm_auth') === '1'; } catch { return false; }
  });
  const [pin, setPin] = useState('');
  const [err, setErr] = useState(false);

  function doAuth() {
    if (pin === ADMIN_PIN) {
      try { sessionStorage.setItem('12he_crm_auth', '1'); } catch { /**/ }
      setAuthed(true);
    } else { setErr(true); }
  }

  if (!authed) return (
    <div className="min-h-screen bg-gray-900 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl p-8 w-full max-w-sm shadow-2xl text-center">
        <div className="text-5xl mb-3">📈</div>
        <h1 className="text-xl font-bold mb-1 text-gray-800">Dashboard</h1>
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
  return <Dashboard />;
}
