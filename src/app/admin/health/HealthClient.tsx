'use client';
import { useState, useEffect, useCallback, useMemo } from 'react';
import { LEADS_URL } from '@/lib/config';

const ADMIN_PIN = '12he2024';

type Lead = { row: number; timestamp: string; name: string; phone: string; source: string; product: string; utm_source?: string; utm_medium?: string; city?: string };
type Check = { state: 'idle' | 'running' | 'ok' | 'warn' | 'fail'; text: string };

const cleanTs = (ts: string) => (ts || '').replace(/\s*GMT[+-]\d{4}\s*\([^)]*\)/g, '').trim();
const tsOf = (l: Lead) => { const d = new Date(cleanTs(l.timestamp)); return isNaN(d.getTime()) ? null : d; };
const dayKey = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const isAds = (l: Lead) => /google|cpc|ads/i.test(`${l.utm_source || ''} ${l.utm_medium || ''}`);

// Reads the lead sheet and tells apart "script blocked / error" from "sheet is empty"
function readLeads(timeoutMs = 20000): Promise<{ leads: Lead[]; ms: number }> {
  return new Promise((resolve, reject) => {
    const t0 = Date.now();
    const cb = '_health_' + t0;
    const script = document.createElement('script');
    const done = () => { clearTimeout(timer); delete (window as unknown as Record<string, unknown>)[cb]; script.remove(); };
    const timer = setTimeout(() => { done(); reject(new Error(`no answer in ${timeoutMs / 1000}s`)); }, timeoutMs);
    (window as unknown as Record<string, unknown>)[cb] = (data: { leads?: Lead[] }) => { done(); resolve({ leads: data?.leads || [], ms: Date.now() - t0 }); };
    script.onerror = () => { done(); reject(new Error('lead script could not be loaded')); };
    script.src = `${LEADS_URL}?action=getLeads&callback=${cb}&t=${t0}`;
    document.head.appendChild(script);
  });
}

const icon = { idle: '⚪', running: '⏳', ok: '✅', warn: '⚠️', fail: '❌' } as const;

export default function HealthClient() {
  const [pin, setPin] = useState('');
  const [authed, setAuthed] = useState(false);
  const [pinError, setPinError] = useState(false);

  const [leads, setLeads] = useState<Lead[] | null>(null);
  const [sheetCheck, setSheetCheck] = useState<Check>({ state: 'idle', text: '' });
  const [prodCheck, setProdCheck] = useState<Check>({ state: 'idle', text: '' });
  const [writeCheck, setWriteCheck] = useState<Check>({ state: 'idle', text: 'Not run yet. Adds one row named TEST to the sheet.' });

  const runReadChecks = useCallback(async () => {
    setSheetCheck({ state: 'running', text: 'Reading the lead sheet…' });
    setProdCheck({ state: 'running', text: 'Reading the product sheet…' });
    readLeads().then(({ leads: l, ms }) => {
      setLeads(l);
      setSheetCheck({ state: ms > 8000 ? 'warn' : 'ok', text: `Lead sheet answered in ${(ms / 1000).toFixed(1)}s with ${l.length} rows.${ms > 8000 ? ' Slow: form submissions may time out.' : ''}` });
    }).catch(e => setSheetCheck({ state: 'fail', text: `Lead sheet problem: ${e.message}. New leads may not be saving.` }));
    const t0 = Date.now();
    fetch('/api/products', { cache: 'no-store' }).then(r => r.json()).then(d => {
      const n = d?.products?.length || 0, ms = Date.now() - t0;
      setProdCheck(n ? { state: ms > 8000 ? 'warn' : 'ok', text: `Product sheet answered in ${(ms / 1000).toFixed(1)}s with ${n} products.` } : { state: 'fail', text: 'Product sheet returned nothing. The site would show no packages.' });
    }).catch(() => setProdCheck({ state: 'fail', text: 'Product sheet could not be reached.' }));
  }, []);

  useEffect(() => { if (authed) runReadChecks(); }, [authed, runReadChecks]);

  // Write test: send a TEST lead exactly like the website form does, then look for it in the sheet
  const runWriteTest = async () => {
    const stamp = Date.now();
    const name = `TEST health check ${stamp}`;
    setWriteCheck({ state: 'running', text: 'Sending a test lead through the website route…' });
    const t0 = Date.now();
    try {
      const res = await fetch('/api/submit-lead', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, phone: '9000000000', product: 'Health check', source: 'health-check', city: '', notes: 'Automatic test from /admin/health. Safe to delete.' }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok || !j.ok) return setWriteCheck({ state: 'fail', text: `The website could not hand the lead to the sheet (${j.error || res.status}). Real leads would fail the same way.` });
      let found = false;
      for (let i = 0; i < 4 && !found; i++) {
        await new Promise(r => setTimeout(r, i === 0 ? 1500 : 3000));
        const { leads: l } = await readLeads(15000).catch(() => ({ leads: [] as Lead[] }));
        if (l.some(x => x.name === name)) { found = true; setLeads(l); }
      }
      const secs = ((Date.now() - t0) / 1000).toFixed(1);
      setWriteCheck(found
        ? { state: 'ok', text: `Test lead saved and visible in the CRM after ${secs}s. The pipeline works. Delete the TEST row in the CRM.` }
        : { state: 'warn', text: 'The route said OK but the row did not show up within 12 seconds. Open the leads sheet and check, then run again.' });
    } catch (e) {
      setWriteCheck({ state: 'fail', text: `Test failed: ${e instanceof Error ? e.message : 'unknown error'}` });
    }
  };

  const stats = useMemo(() => {
    if (!leads) return null;
    const real = leads.filter(l => l.source !== 'health-check' && !/^TEST health check/.test(l.name || ''));
    const dated = real.map(l => ({ l, d: tsOf(l) })).filter(x => x.d) as { l: Lead; d: Date }[];
    const days: { key: string; total: number; ads: number; soft: number }[] = [];
    for (let i = 13; i >= 0; i--) {
      const key = dayKey(new Date(Date.now() - i * 86400000));
      const inDay = dated.filter(x => dayKey(x.d) === key);
      days.push({ key, total: inDay.length, ads: inDay.filter(x => isAds(x.l)).length, soft: inDay.filter(x => x.l.source === 'soft-capture').length });
    }
    const last = dated.reduce<Date | null>((m, x) => (!m || x.d > m ? x.d : m), null);
    const sum = (a: typeof days) => a.reduce((s, d) => s + d.total, 0);
    const recent3 = sum(days.slice(-3)) / 3;
    const prev7 = sum(days.slice(-10, -3)) / 7;
    const bySource = new Map<string, number>();
    dated.filter(x => Date.now() - x.d.getTime() < 14 * 86400000).forEach(x => bySource.set(x.l.source || 'unknown', (bySource.get(x.l.source || 'unknown') || 0) + 1));
    return { days, last, recent3, prev7, bySource: [...bySource.entries()].sort((a, b) => b[1] - a[1]), max: Math.max(1, ...days.map(d => d.total)) };
  }, [leads]);

  const ago = (d: Date | null) => {
    if (!d) return 'none found';
    const m = Math.round((Date.now() - d.getTime()) / 60000);
    return m < 60 ? `${m} min ago` : m < 2880 ? `${Math.round(m / 60)} hours ago` : `${Math.round(m / 1440)} days ago`;
  };

  if (!authed) return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-lg p-8 w-full max-w-sm text-center">
        <div className="text-4xl mb-3">🩺</div>
        <h1 className="text-xl font-bold text-gray-800 mb-1">Lead Health</h1>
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

  const drop = stats && stats.prev7 >= 2 && stats.recent3 < stats.prev7 * 0.5;
  const row = (c: Check, title: string) => (
    <div className="flex gap-3 items-start py-3 border-b border-gray-100 last:border-0">
      <span className="text-lg leading-6">{icon[c.state]}</span>
      <div className="min-w-0"><div className="text-sm font-bold text-gray-800">{title}</div><div className="text-xs text-gray-500 mt-0.5">{c.text}</div></div>
    </div>
  );

  return (
    <div className="min-h-screen bg-gray-50 pb-16">
      <div className="bg-white border-b border-gray-200 sticky top-0 z-10 px-4 py-3 flex items-center justify-between">
        <div><h1 className="font-bold text-gray-800">🩺 Lead Health</h1><p className="text-xs text-gray-400">Is the lead pipeline working?</p></div>
        <div className="flex gap-2">
          <a href="/admin/leads" className="text-xs font-bold px-3 py-2 rounded-xl bg-blue-50 text-blue-600 border border-blue-200">📊 CRM</a>
          <a href="/admin" className="text-xs font-bold px-3 py-2 rounded-xl bg-gray-100 text-gray-600 border border-gray-200">⚙️ Admin</a>
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 py-4 space-y-4">
        {drop && stats && (
          <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-2xl px-4 py-3">
            <b>Leads have dropped.</b> Last 3 days: {stats.recent3.toFixed(1)} per day, previous week: {stats.prev7.toFixed(1)} per day. If the test below passes, the website is fine and the cause is traffic (check Google Ads balance, budget and disapproved ads).
          </div>
        )}

        <div className="bg-white rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-1">
            <h2 className="font-bold text-gray-700 text-sm uppercase tracking-wide">Checks</h2>
            <button onClick={runReadChecks} className="text-xs font-bold text-orange-600">↻ Re-run</button>
          </div>
          {row(sheetCheck, 'Lead sheet (reading)')}
          {row(prodCheck, 'Product sheet (website packages)')}
          {row(writeCheck, 'Lead saving (full test)')}
          <button onClick={runWriteTest} disabled={writeCheck.state === 'running'}
            className="mt-3 w-full bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white font-bold py-3 rounded-xl text-sm">
            {writeCheck.state === 'running' ? 'Testing…' : '▶ Send a test lead now'}
          </button>
        </div>

        {stats && (
          <>
            <div className="grid grid-cols-3 gap-3">
              <div className="bg-white rounded-2xl p-4 shadow-sm text-center"><div className="text-[11px] text-gray-400 font-semibold">LAST LEAD</div><div className="text-sm font-extrabold text-gray-800 mt-1">{ago(stats.last)}</div></div>
              <div className="bg-white rounded-2xl p-4 shadow-sm text-center"><div className="text-[11px] text-gray-400 font-semibold">TODAY</div><div className="text-xl font-extrabold text-gray-800">{stats.days[13].total}</div></div>
              <div className="bg-white rounded-2xl p-4 shadow-sm text-center"><div className="text-[11px] text-gray-400 font-semibold">LAST 7 DAYS</div><div className="text-xl font-extrabold text-gray-800">{stats.days.slice(-7).reduce((s, d) => s + d.total, 0)}</div></div>
            </div>

            <div className="bg-white rounded-2xl p-5 shadow-sm">
              <h2 className="font-bold text-gray-700 text-sm uppercase tracking-wide mb-3">Leads per day (last 14 days)</h2>
              <div className="space-y-1.5">
                {[...stats.days].reverse().map(d => (
                  <div key={d.key} className="flex items-center gap-2 text-xs">
                    <span className="w-20 text-gray-500 shrink-0">{new Date(d.key).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', weekday: 'short' })}</span>
                    <div className="flex-1 bg-gray-100 rounded h-4 overflow-hidden"><div className="bg-orange-400 h-4" style={{ width: `${(d.total / stats.max) * 100}%` }} /></div>
                    <span className="w-24 text-right text-gray-700 font-semibold shrink-0">{d.total} <span className="text-gray-400 font-normal">· ads {d.ads}</span></span>
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-gray-400 mt-3">Includes quick-capture leads (typed a phone number, then left). Days with 0 and a pass on the test above usually mean fewer visitors, not a broken form.</p>
            </div>

            <div className="bg-white rounded-2xl p-5 shadow-sm">
              <h2 className="font-bold text-gray-700 text-sm uppercase tracking-wide mb-2">Where leads came from (14 days)</h2>
              {stats.bySource.length === 0 && <p className="text-xs text-gray-400">No leads in the last 14 days.</p>}
              {stats.bySource.map(([s, n]) => <div key={s} className="flex justify-between text-sm py-1 border-b border-gray-50 last:border-0"><span className="text-gray-600">{s}</span><b className="text-gray-800">{n}</b></div>)}
            </div>
          </>
        )}

        <div className="bg-white rounded-2xl p-5 shadow-sm text-xs text-gray-600 space-y-1.5">
          <h2 className="font-bold text-gray-700 text-sm uppercase tracking-wide mb-1">If checks pass but leads are still low</h2>
          <p>1. Google Ads: balance not at zero, no &quot;Limited by budget&quot;, no disapproved ads, impressions and clicks not dropped.</p>
          <p>2. Google Ads → Goals: conversion status is &quot;Recording&quot; (not &quot;No recent conversions&quot;).</p>
          <p>3. Search Console: no new &quot;Server error (5xx)&quot; or indexing drop.</p>
          <p>4. Open the live site on your phone, tap the WhatsApp button, submit a test number and see it here within 10 seconds.</p>
        </div>
      </div>
    </div>
  );
}
