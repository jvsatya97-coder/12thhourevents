'use client';
import { useState, useEffect, useCallback, useRef } from 'react';
import { LEADS_URL } from '@/lib/config';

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
  cancelReason?: string;
};

function getLeadsFromSheet(url: string): Promise<Lead[]> {
  return new Promise<Lead[]>((resolve) => {
    const cb = '_agentLeads_' + Date.now();
    (window as any)[cb] = (data: { leads: Lead[] }) => {
      delete (window as any)[cb]; document.head.removeChild(script); resolve(data?.leads || []);
    };
    const script = document.createElement('script');
    script.src = `${url}?action=getLeads&callback=${cb}`;
    script.onerror = () => { delete (window as any)[cb]; resolve([]); };
    document.head.appendChild(script);
  });
}

function updateLeadInSheet(url: string, row: number, field: string, value: string): Promise<void> {
  return new Promise<void>((resolve) => {
    const cb = '_agentUpdate_' + Date.now();
    (window as any)[cb] = () => { delete (window as any)[cb]; document.head.removeChild(script); resolve(); };
    const script = document.createElement('script');
    script.src = `${url}?action=updateLead&row=${row}&field=${encodeURIComponent(field)}&value=${encodeURIComponent(value)}&callback=${cb}`;
    script.onerror = () => { delete (window as any)[cb]; resolve(); };
    document.head.appendChild(script);
  });
}

function normStatus(s: string) {
  return (s || 'initiations').toLowerCase().replace(/[^a-z]/g, '');
}

function fmtDate(ts: string) {
  if (!ts) return '—';
  const d = new Date(cleanTs(ts));
  if (isNaN(d.getTime())) return ts;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function daysUntilFollowup(followup: string): number | null {
  if (!followup) return null;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const fu = new Date(followup); fu.setHours(0, 0, 0, 0);
  return Math.round((fu.getTime() - today.getTime()) / 86400000);
}

type TabType = 'today' | 'upcoming' | 'overdue' | 'all';

export default function AgentPageClient({ agentParam }: { agentParam: string }) {
  const agentName = agentParam.charAt(0).toUpperCase() + agentParam.slice(1);

  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<TabType>('today');
  const [saving, setSaving] = useState<number | null>(null);
  const [selected, setSelected] = useState<Lead | null>(null);
  const [noteText, setNoteText] = useState('');
  const knownRef = useRef<Set<number> | null>(null);
  const [newIds, setNewIds] = useState<Set<number>>(new Set());

  const loadLeads = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    const data = await getLeadsFromSheet(LEADS_URL);
    // Only this agent's leads
    const mine = data.filter(l => (l.assignee || '').toLowerCase() === agentParam.toLowerCase());
    if (knownRef.current === null) {
      knownRef.current = new Set(mine.map(l => l.row));
      setNewIds(new Set());
    } else {
      const fresh = new Set<number>();
      mine.forEach(l => { if (!knownRef.current!.has(l.row)) fresh.add(l.row); });
      knownRef.current = new Set(mine.map(l => l.row));
      if (fresh.size > 0) setNewIds(fresh);
    }
    setLeads(mine);
    if (!silent) setLoading(false);
  }, [agentParam]);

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
    setSaving(lead.row);
    setLeads(prev => prev.map(l => l.row === lead.row ? { ...l, [field]: value } : l));
    if (selected?.row === lead.row) setSelected(prev => prev ? { ...prev, [field]: value } : prev);
    await updateLeadInSheet(LEADS_URL, lead.row, field, value);
    setSaving(null);
  }, [selected]);

  // Partition leads
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const todayStr = today.toISOString().slice(0, 10);

  const todayLeads   = leads.filter(l => l.followup && l.followup.slice(0, 10) === todayStr && normStatus(l.status) !== 'cancelled');
  const overdueLeads = leads.filter(l => l.followup && l.followup.slice(0, 10) < todayStr && normStatus(l.status) !== 'cancelled');
  const upcomingLeads = leads.filter(l => l.followup && l.followup.slice(0, 10) > todayStr && normStatus(l.status) !== 'cancelled');
  const allLeads = [...leads].sort((a, b) => {
    const ta = new Date(cleanTs(a.timestamp || '')).getTime() || 0;
    const tb = new Date(cleanTs(b.timestamp || '')).getTime() || 0;
    return tb - ta;
  });

  const displayLeads: Lead[] = (() => {
    if (tab === 'today') return todayLeads.sort((a, b) => (a.followup || '').localeCompare(b.followup || ''));
    if (tab === 'overdue') return overdueLeads.sort((a, b) => (a.followup || '').localeCompare(b.followup || ''));
    if (tab === 'upcoming') return upcomingLeads.sort((a, b) => (a.followup || '').localeCompare(b.followup || ''));
    return allLeads;
  })();

  const totalActive = leads.filter(l => normStatus(l.status) !== 'cancelled').length;

  // Status colors
  const STATUS_COLORS: Record<string, { bg: string; text: string; badge: string }> = {
    initiations: { bg: 'bg-yellow-50', text: 'text-yellow-800', badge: 'bg-yellow-400' },
    followups:   { bg: 'bg-blue-50',   text: 'text-blue-800',   badge: 'bg-blue-500' },
    cancelled:   { bg: 'bg-red-50',    text: 'text-red-800',    badge: 'bg-red-500' },
  };

  return (
    <div className="min-h-screen bg-gray-100">
      {/* Top bar */}
      <div className="bg-gray-900 text-white px-4 py-3 sticky top-0 z-20">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-orange-500 flex items-center justify-center font-bold text-white text-lg">
              {agentName[0]}
            </div>
            <div>
              <p className="font-bold">{agentName}</p>
              <p className="text-xs text-gray-400">{totalActive} active leads</p>
            </div>
            {newIds.size > 0 && (
              <span className="animate-pulse bg-orange-500 text-white text-xs font-bold px-2 py-1 rounded-full">
                🔔 {newIds.size} new
              </span>
            )}
          </div>
          <a href="/admin/leads" className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-gray-700 hover:bg-gray-600 transition">
            ← Main CRM
          </a>
        </div>
      </div>

      {/* Stats strip */}
      <div className="bg-white border-b border-gray-200 px-4 py-2">
        <div className="max-w-2xl mx-auto flex items-center gap-4 text-sm flex-wrap">
          <span className="font-semibold text-red-500">🔥 {overdueLeads.length} overdue</span>
          <span className="font-semibold text-orange-500">☀️ {todayLeads.length} today</span>
          <span className="font-semibold text-blue-500">📅 {upcomingLeads.length} upcoming</span>
          <span className="font-semibold text-gray-400 ml-auto">Total: {leads.length}</span>
        </div>
      </div>

      {/* Tabs */}
      <div className="bg-white border-b border-gray-200 px-4">
        <div className="max-w-2xl mx-auto flex gap-1">
          {([
            { key: 'today',    label: `☀️ Today (${todayLeads.length})` },
            { key: 'overdue',  label: `🔥 Overdue (${overdueLeads.length})` },
            { key: 'upcoming', label: `📅 Upcoming (${upcomingLeads.length})` },
            { key: 'all',      label: `📋 All (${leads.length})` },
          ] as { key: TabType; label: string }[]).map(t => (
            <button key={t.key} onClick={() => setTab(t.key)}
              className={`px-3 py-3 text-xs font-bold border-b-2 transition whitespace-nowrap ${
                tab === t.key
                  ? 'border-orange-500 text-orange-600'
                  : 'border-transparent text-gray-400 hover:text-gray-600'
              }`}>
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 py-4 space-y-3">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-20 text-gray-400">
            <div className="w-8 h-8 border-2 border-orange-400 border-t-transparent rounded-full animate-spin mb-3" />
            <p className="text-sm">Loading your leads…</p>
          </div>
        ) : displayLeads.length === 0 ? (
          <div className="text-center py-16 text-gray-400">
            <p className="text-5xl mb-3">
              {tab === 'today' ? '☀️' : tab === 'overdue' ? '✅' : tab === 'upcoming' ? '📅' : '📭'}
            </p>
            <p className="font-semibold">
              {tab === 'today' ? 'No follow-ups due today' :
               tab === 'overdue' ? 'No overdue follow-ups!' :
               tab === 'upcoming' ? 'No upcoming follow-ups' :
               'No leads assigned yet'}
            </p>
            <p className="text-xs mt-1 text-gray-300">
              {tab === 'today' || tab === 'upcoming' ? 'Set a follow-up date in the main CRM to see leads here.' : ''}
            </p>
          </div>
        ) : (
          displayLeads.map(lead => {
            const st = normStatus(lead.status);
            const sc = STATUS_COLORS[st] || STATUS_COLORS['initiations'];
            const days = daysUntilFollowup(lead.followup);
            const isNew = newIds.has(lead.row);
            const isSaving = saving === lead.row;

            let followupBadge = null;
            if (days !== null) {
              if (days < 0) followupBadge = { label: `${Math.abs(days)}d overdue`, cls: 'bg-red-100 text-red-700 font-bold' };
              else if (days === 0) followupBadge = { label: 'DUE TODAY', cls: 'bg-orange-500 text-white font-bold animate-pulse' };
              else if (days === 1) followupBadge = { label: 'Tomorrow', cls: 'bg-yellow-100 text-yellow-700 font-semibold' };
              else followupBadge = { label: `In ${days}d`, cls: 'bg-blue-100 text-blue-700 font-semibold' };
            }

            return (
              <div key={lead.row}
                className={`rounded-2xl border shadow-sm overflow-hidden transition ${isNew ? 'ring-2 ring-orange-400' : ''} ${sc.bg}`}>
                {/* Lead header */}
                <div className="px-4 pt-3 pb-2 flex items-start justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-bold text-gray-800">{lead.name || '—'}</p>
                      {isNew && <span className="text-[10px] bg-orange-500 text-white px-1.5 py-0.5 rounded-full font-bold">NEW</span>}
                      <span className={`text-[10px] px-2 py-0.5 rounded-full text-white ${sc.badge}`}>{st}</span>
                    </div>
                    <p className="text-xs text-gray-500 mt-0.5">{lead.product || '—'} · {lead.city || '—'}</p>
                    <a href={`tel:${lead.phone}`} className="text-xs font-mono text-blue-600 hover:underline">{lead.phone}</a>
                  </div>
                  {followupBadge && (
                    <span className={`text-[10px] px-2 py-1 rounded-full whitespace-nowrap ${followupBadge.cls}`}>
                      {followupBadge.label}
                    </span>
                  )}
                </div>

                {/* Follow-up date picker */}
                <div className="px-4 py-2 flex items-center gap-2 border-t border-black/5">
                  <span className="text-xs text-gray-500 whitespace-nowrap">📅 Follow-up:</span>
                  <input type="date" value={lead.followup || ''}
                    onChange={e => updateLead(lead, 'followup', e.target.value)}
                    className="border border-gray-200 rounded-lg px-2 py-1 text-xs flex-1 outline-none focus:border-orange-400 bg-white/80" />
                  {lead.date && <span className="text-[10px] text-gray-400 whitespace-nowrap">Event: {lead.date}</span>}
                </div>

                {/* Status change */}
                <div className="px-4 py-2 border-t border-black/5 flex items-center gap-2">
                  <span className="text-xs text-gray-500">Status:</span>
                  <select value={st} onChange={e => updateLead(lead, 'status', e.target.value)} disabled={isSaving}
                    className="text-xs font-semibold border border-gray-200 rounded-lg px-2 py-1 outline-none focus:border-orange-400 bg-white/80 flex-1">
                    <option value="initiations">🟡 Initiations</option>
                    <option value="followups">🔵 Follow Ups</option>
                    <option value="cancelled">🔴 Cancelled</option>
                  </select>
                  {isSaving && <span className="text-[10px] text-orange-500 animate-pulse">saving…</span>}
                </div>

                {/* Quick note */}
                <div className="px-4 py-2 border-t border-black/5">
                  <textarea
                    value={lead.crmNotes || ''}
                    onChange={e => setLeads(prev => prev.map(l => l.row === lead.row ? { ...l, crmNotes: e.target.value } : l))}
                    onBlur={e => updateLead(lead, 'crmNotes', e.target.value)}
                    placeholder="Quick note…"
                    rows={1}
                    className="w-full text-xs border border-gray-200 rounded-xl px-3 py-1.5 outline-none focus:border-orange-400 resize-none bg-white/60"
                  />
                </div>

                {/* Action buttons */}
                <div className="px-4 pb-3 pt-1 flex gap-2">
                  <a href={`tel:+91${lead.phone.replace(/\D/g, '').slice(-10)}`}
                    className="flex-1 flex items-center justify-center gap-1 text-xs font-bold bg-gray-800 hover:bg-gray-900 text-white py-2 rounded-xl transition">
                    📞 Call
                  </a>
                  <a href={`https://wa.me/91${lead.phone.replace(/\D/g, '').slice(-10)}?text=Hi ${encodeURIComponent(lead.name || '')}, this is regarding your ${encodeURIComponent(lead.product || 'decoration')} enquiry.`}
                    target="_blank" rel="noopener noreferrer"
                    className="flex-1 flex items-center justify-center gap-1 text-xs font-bold bg-green-600 hover:bg-green-700 text-white py-2 rounded-xl transition">
                    💬 WhatsApp
                  </a>
                  <button onClick={() => setSelected(lead)}
                    className="flex-1 text-xs font-semibold border border-gray-200 bg-white/70 hover:bg-white py-2 rounded-xl transition">
                    View →
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Detail drawer */}
      {selected && (
        <div className="fixed inset-0 z-[9999] flex" onClick={() => setSelected(null)}>
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" />
          <div className="relative ml-auto w-full max-w-sm bg-white h-full overflow-y-auto shadow-2xl"
            onClick={e => e.stopPropagation()}>
            <div className="sticky top-0 bg-white border-b px-5 py-4 flex items-center justify-between z-10">
              <div>
                <h2 className="font-bold text-gray-800">{selected.name}</h2>
                <p className="text-xs text-gray-400">{selected.product} · {selected.city}</p>
              </div>
              <button onClick={() => setSelected(null)} className="w-9 h-9 flex items-center justify-center rounded-full bg-gray-100 hover:bg-gray-200 text-lg">✕</button>
            </div>
            <div className="px-5 py-4 space-y-4">
              {/* Phone */}
              <div className="bg-gray-50 rounded-xl p-3">
                <p className="text-[10px] text-gray-400 font-semibold uppercase mb-1">Phone</p>
                <a href={`tel:${selected.phone}`} className="font-mono text-blue-600 font-semibold hover:underline">{selected.phone}</a>
              </div>
              {/* Event details */}
              <div className="grid grid-cols-2 gap-2">
                {[['Event Date', selected.date], ['Time', selected.timeslot], ['Venue', selected.venue], ['Received', fmtDate(selected.timestamp)]].map(([k, v]) => v ? (
                  <div key={k} className="bg-gray-50 rounded-xl p-3">
                    <p className="text-[10px] text-gray-400 font-semibold uppercase mb-1">{k}</p>
                    <p className="text-sm font-semibold text-gray-800">{v}</p>
                  </div>
                ) : null)}
              </div>
              {/* Customer notes */}
              {selected.notes && (
                <div className="bg-blue-50 rounded-xl p-3">
                  <p className="text-[10px] text-gray-400 font-semibold uppercase mb-1">Customer Message</p>
                  <p className="text-sm text-gray-700 whitespace-pre-wrap">{selected.notes}</p>
                </div>
              )}
              {/* CRM notes */}
              <div>
                <p className="text-xs font-semibold text-gray-500 uppercase mb-2">My Notes</p>
                <textarea value={selected.crmNotes || ''} onChange={e => setSelected(p => p ? { ...p, crmNotes: e.target.value } : p)}
                  onBlur={e => updateLead(selected, 'crmNotes', e.target.value)}
                  placeholder="Add notes…" rows={3}
                  className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm outline-none focus:border-orange-400 resize-none" />
              </div>
              {/* Follow-up */}
              <div>
                <p className="text-xs font-semibold text-gray-500 uppercase mb-2">Follow-Up Date</p>
                <input type="date" value={selected.followup || ''} onChange={e => updateLead(selected, 'followup', e.target.value)}
                  className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm outline-none focus:border-orange-400" />
              </div>
              {/* Status */}
              <div>
                <p className="text-xs font-semibold text-gray-500 uppercase mb-2">Status</p>
                <select value={normStatus(selected.status)} onChange={e => updateLead(selected, 'status', e.target.value)}
                  className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm font-semibold outline-none focus:border-orange-400 bg-white">
                  <option value="initiations">🟡 Initiations</option>
                  <option value="followups">🔵 Follow Ups</option>
                  <option value="cancelled">🔴 Cancelled</option>
                </select>
              </div>
              {/* CTA */}
              <div className="grid grid-cols-2 gap-3">
                <a href={`tel:+91${selected.phone.replace(/\D/g, '').slice(-10)}`}
                  className="flex items-center justify-center gap-2 bg-gray-800 hover:bg-gray-900 text-white font-bold py-3.5 rounded-2xl transition text-sm">
                  📞 Call
                </a>
                <a href={`https://wa.me/91${selected.phone.replace(/\D/g, '').slice(-10)}?text=Hi ${encodeURIComponent(selected.name || '')}, this is regarding your decoration enquiry.`}
                  target="_blank" rel="noopener noreferrer"
                  className="flex items-center justify-center gap-2 bg-green-600 hover:bg-green-700 text-white font-bold py-3.5 rounded-2xl transition text-sm">
                  💬 WhatsApp
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
