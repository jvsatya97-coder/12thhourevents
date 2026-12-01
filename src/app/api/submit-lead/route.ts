import { NextRequest, NextResponse } from 'next/server';
import { LEADS_URL } from '@/lib/config';

export const runtime = 'edge'; // fast, runs at the edge

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    // Build GAS URL — server-side fetch has no CORS restrictions
    // action=createLead tells the GAS script to append a new row
    const params = new URLSearchParams({ action: 'createLead', ...body, callback: '_' });
    const url = `${LEADS_URL}?${params.toString()}`;

    const res = await fetch(url, {
      method: 'GET',
      headers: { 'User-Agent': '12HEServer/1.0' },
      signal: AbortSignal.timeout(12000),
    });

    // GAS returns JSONP like: _({"ok":true})
    // We just need to confirm it responded — any 200 means GAS received it
    if (res.ok) {
      const text = await res.text();
      // Parse the JSONP response: _({...}) → {...}
      const match = text.match(/^[^(]+\((.+)\)\s*;?\s*$/s);
      if (match) {
        try {
          const data = JSON.parse(match[1]);
          return NextResponse.json({ ok: data.ok !== false, source: 'gas' });
        } catch { /* json parse failed, but GAS responded */ }
      }
      return NextResponse.json({ ok: true, source: 'gas_raw' });
    }

    return NextResponse.json({ ok: false, error: `GAS returned ${res.status}` }, { status: 502 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'unknown';
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}
