import { NextRequest, NextResponse } from 'next/server';
import { cityFromHeaders } from '@/lib/geoCity';

export const dynamic = 'force-dynamic';

// Tells a first-time visitor which of our cities they are in (from their IP, via the host's geo headers).
export async function GET(req: NextRequest) {
  return NextResponse.json({ city: cityFromHeaders(req.headers) }, { headers: { 'Cache-Control': 'private, no-store' } });
}
