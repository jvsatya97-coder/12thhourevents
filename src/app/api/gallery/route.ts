import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Work Gallery storage: photos are committed to the GitHub repo (public/gallery/...) like the
// product photos, and served through the jsDelivr CDN. A single index.json lists them.
// Commits carry [skip netlify] so uploading never triggers a site rebuild.
const OWNER = 'jvsatya97-coder';
const REPO = '12thhourevents';
const BRANCH = 'main';
const ADMIN_PIN = '12he2024'; // same PIN as the other admin pages
const INDEX_PATH = 'public/gallery/index.json';
const CDN = `https://cdn.jsdelivr.net/gh/${OWNER}/${REPO}@${BRANCH}/public/gallery`;

// Videos are split by the browser into ~2 MB parts (a single request can't carry a whole video),
// each part is committed to gallery-media/ (outside public/, so it is never part of the website
// deploy) and the browser joins the parts again when playing or sharing.
const MEDIA_CDN = `https://cdn.jsdelivr.net/gh/${OWNER}/${REPO}@${BRANCH}/gallery-media`;
const MAX_PARTS = 20;
const ID_RE = /^[a-z0-9]{6,24}$/;

export type GalleryPhoto = {
  type?: 'photo' | 'video'; // missing = photo
  id: string;
  file: string;
  url: string;
  thumb: string;
  parts?: number; // videos: number of 2 MB parts
  mime?: string;
  size?: number;
  eventId: string;
  title: string;
  occasion: string;
  theme: string;
  city: string;
  eventDate: string;
  price: string;
  notes: string;
  createdAt: number;
};

const token = () => process.env.GITHUB_TOKEN || '';
const authed = (req: NextRequest) => req.headers.get('x-admin-pin') === ADMIN_PIN;
const fail = (error: string, status = 500) => NextResponse.json({ ok: false, error }, { status });
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

function gh(path: string, init: RequestInit = {}) {
  return fetch(`https://api.github.com/repos/${OWNER}/${REPO}/contents/${path}`, {
    ...init,
    cache: 'no-store',
    headers: {
      Authorization: `Bearer ${token()}`,
      'User-Agent': '12HEServer/1.0',
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
    },
  });
}

async function readIndex(): Promise<{ photos: GalleryPhoto[]; sha?: string }> {
  const r = await gh(`${INDEX_PATH}?ref=${BRANCH}`);
  if (r.status === 404) return { photos: [] };
  if (!r.ok) throw new Error(`GitHub read error ${r.status}`);
  const j = await r.json();
  const text = Buffer.from(j.content || '', 'base64').toString('utf8');
  const data = text ? JSON.parse(text) : { photos: [] };
  return { photos: Array.isArray(data.photos) ? data.photos : [], sha: j.sha };
}

// Read -> change -> write, retried if someone else changed the index in between.
async function mutateIndex(fn: (photos: GalleryPhoto[]) => GalleryPhoto[], message: string): Promise<GalleryPhoto[]> {
  let lastErr = '';
  for (let attempt = 0; attempt < 5; attempt++) {
    const { photos, sha } = await readIndex();
    const next = fn(photos);
    const body: Record<string, unknown> = {
      message: `${message} [skip netlify]`,
      content: Buffer.from(JSON.stringify({ photos: next }, null, 1)).toString('base64'),
      branch: BRANCH,
    };
    if (sha) body.sha = sha;
    const r = await gh(INDEX_PATH, { method: 'PUT', body: JSON.stringify(body) });
    if (r.ok) return next;
    lastErr = `GitHub write error ${r.status}`;
    if (r.status !== 409 && r.status !== 422) break;
    await sleep(400 * (attempt + 1));
  }
  throw new Error(lastErr || 'Could not update gallery index');
}

async function putFile(path: string, buf: Buffer, message: string) {
  let lastErr = '';
  for (let attempt = 0; attempt < 4; attempt++) {
    const r = await gh(path, {
      method: 'PUT',
      body: JSON.stringify({ message: `${message} [skip netlify]`, content: buf.toString('base64'), branch: BRANCH }),
    });
    if (r.ok) return;
    lastErr = `GitHub error ${r.status}: ${(await r.text()).slice(0, 200)}`;
    if (r.status === 422) { // a retried part that was in fact saved the first time
      const ex = await gh(`${path}?ref=${BRANCH}`);
      if (ex.ok) return;
    }
    if (r.status !== 409) break;
    await sleep(400 * (attempt + 1));
  }
  throw new Error(lastErr);
}

async function deleteFile(path: string) {
  const r = await gh(`${path}?ref=${BRANCH}`);
  if (!r.ok) return;
  const { sha } = await r.json();
  for (let attempt = 0; attempt < 3; attempt++) {
    const d = await gh(path, { method: 'DELETE', body: JSON.stringify({ message: `gallery delete [skip netlify]`, sha, branch: BRANCH }) });
    if (d.ok || d.status !== 409) return;
    await sleep(400);
  }
}

const clean = (v: unknown, max = 200) => String(v ?? '').replace(/[<>]/g, '').trim().slice(0, max);

export async function GET(req: NextRequest) {
  if (!authed(req)) return fail('Wrong PIN', 401);
  if (!token()) return fail('GITHUB_TOKEN not set on server');
  try {
    const { photos } = await readIndex();
    return NextResponse.json({ ok: true, photos }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    return fail(e instanceof Error ? e.message : 'Unknown error');
  }
}

// Video step 2/3: finish a video whose parts have all been uploaded
async function finishVideo(req: NextRequest) {
  const b = await req.json();
  const id = String(b.videoId || '');
  const parts = Number(b.parts);
  if (!ID_RE.test(id) || !Number.isInteger(parts) || parts < 1 || parts > MAX_PARTS) return fail('Bad video details', 400);
  const meta = b.meta || {};
  const entry: GalleryPhoto = {
    type: 'video', id, file: id,
    url: `${MEDIA_CDN}/video/${id}`,
    thumb: b.hasThumb ? `${CDN}/thumb/${id}.jpg` : '',
    parts, mime: clean(b.mime, 40) || 'video/mp4', size: Number(b.size) || 0,
    eventId: clean(meta.eventId, 40) || id,
    title: clean(meta.title), occasion: clean(meta.occasion, 60), theme: clean(meta.theme, 80), city: clean(meta.city, 60),
    eventDate: clean(meta.eventDate, 20), price: clean(meta.price, 20), notes: clean(meta.notes, 500),
    createdAt: Date.now(),
  };
  await mutateIndex(p => [...p, entry], `gallery index add video ${id}`);
  return NextResponse.json({ ok: true, photo: entry });
}

// Video step 1/3: one part (kind=part) or the poster picture (kind=vthumb)
async function videoPiece(fd: FormData) {
  const kind = String(fd.get('kind'));
  const id = String(fd.get('videoId') || '');
  const file = fd.get('file') as File | null;
  if (!ID_RE.test(id) || !file) return fail('Bad upload', 400);
  if (kind === 'vthumb') {
    if (file.size > 600_000) return fail('Poster too large', 413);
    await putFile(`public/gallery/thumb/${id}.jpg`, Buffer.from(await file.arrayBuffer()), `gallery video poster ${id}`);
    return NextResponse.json({ ok: true });
  }
  const index = Number(fd.get('index'));
  if (!Number.isInteger(index) || index < 0 || index >= MAX_PARTS) return fail('Bad part number', 400);
  if (file.size > 2_600_000) return fail('Part too large', 413);
  await putFile(`gallery-media/video/${id}/${String(index).padStart(3, '0')}.part`, Buffer.from(await file.arrayBuffer()), `gallery video ${id} part ${index}`);
  return NextResponse.json({ ok: true });
}

// Upload one photo (full size + small thumbnail) with its details
export async function POST(req: NextRequest) {
  if (!authed(req)) return fail('Wrong PIN', 401);
  if (!token()) return fail('GITHUB_TOKEN not set on server');
  try {
    if ((req.headers.get('content-type') || '').includes('application/json')) return await finishVideo(req);
    const fd = await req.formData();
    if (fd.get('kind') === 'part' || fd.get('kind') === 'vthumb') return await videoPiece(fd);
    const file = fd.get('file') as File | null;
    const thumb = fd.get('thumb') as File | null;
    if (!file || !thumb) return fail('Photo missing', 400);
    if (file.size > 4_500_000 || thumb.size > 600_000) return fail('Photo too large', 413);
    const meta = JSON.parse(String(fd.get('meta') || '{}'));

    const stamp = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    const filename = `${stamp}.jpg`;
    await putFile(`public/gallery/img/${filename}`, Buffer.from(await file.arrayBuffer()), `gallery photo ${filename}`);
    await putFile(`public/gallery/thumb/${filename}`, Buffer.from(await thumb.arrayBuffer()), `gallery thumb ${filename}`);

    const entry: GalleryPhoto = {
      id: stamp,
      file: filename,
      url: `${CDN}/img/${filename}`,
      thumb: `${CDN}/thumb/${filename}`,
      eventId: clean(meta.eventId, 40) || stamp,
      title: clean(meta.title),
      occasion: clean(meta.occasion, 60),
      theme: clean(meta.theme, 80),
      city: clean(meta.city, 60),
      eventDate: clean(meta.eventDate, 20),
      price: clean(meta.price, 20),
      notes: clean(meta.notes, 500),
      createdAt: Date.now(),
    };
    await mutateIndex(p => [...p, entry], `gallery index add ${stamp}`);
    return NextResponse.json({ ok: true, photo: entry });
  } catch (e) {
    return fail(e instanceof Error ? e.message : 'Unknown error');
  }
}

// Edit the details of every photo in one event
export async function PATCH(req: NextRequest) {
  if (!authed(req)) return fail('Wrong PIN', 401);
  try {
    const b = await req.json();
    const eventId = clean(b.eventId, 40);
    if (!eventId) return fail('eventId missing', 400);
    const photos = await mutateIndex(
      p => p.map(x => x.eventId !== eventId ? x : {
        ...x,
        title: clean(b.title), occasion: clean(b.occasion, 60), theme: clean(b.theme, 80), city: clean(b.city, 60),
        eventDate: clean(b.eventDate, 20), price: clean(b.price, 20), notes: clean(b.notes, 500),
      }),
      `gallery edit ${eventId}`,
    );
    return NextResponse.json({ ok: true, photos });
  } catch (e) {
    return fail(e instanceof Error ? e.message : 'Unknown error');
  }
}

export async function DELETE(req: NextRequest) {
  if (!authed(req)) return fail('Wrong PIN', 401);
  try {
    const sp = new URL(req.url).searchParams;
    const part = sp.get('part'); // one leftover video part, e.g. abc123xyz/004
    if (part) {
      if (!/^[a-z0-9]{6,24}\/\d{3}$/.test(part)) return fail('Bad part', 400);
      await deleteFile(`gallery-media/video/${part}.part`);
      return NextResponse.json({ ok: true });
    }
    const id = clean(sp.get('id'), 40);
    if (!id) return fail('id missing', 400);
    let removed: GalleryPhoto | undefined;
    const photos = await mutateIndex(p => { removed = p.find(x => x.id === id); return p.filter(x => x.id !== id); }, `gallery remove ${id}`);
    // Photos: remove both files now. Videos: the page then deletes the parts one by one (too slow for one call).
    const r = removed as GalleryPhoto | undefined;
    if (r && r.type !== 'video') {
      await deleteFile(`public/gallery/img/${r.file}`);
      await deleteFile(`public/gallery/thumb/${r.file}`);
    } else if (r?.thumb) {
      await deleteFile(`public/gallery/thumb/${r.file}.jpg`);
    }
    return NextResponse.json({ ok: true, photos, removed: r ? { id: r.id, type: r.type, parts: r.parts } : null });
  } catch (e) {
    return fail(e instanceof Error ? e.message : 'Unknown error');
  }
}
