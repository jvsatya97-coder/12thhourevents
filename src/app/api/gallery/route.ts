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

const VIDEO_CLOUD = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD || 'w1ficzbb';

export type GalleryPhoto = {
  type?: 'photo' | 'video'; // missing = photo
  id: string;
  file: string;
  url: string;
  thumb: string;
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

// Add a video that the browser already uploaded straight to Cloudinary (videos are too big to pass
// through this server). Only the links and details are stored in the index.
async function addVideo(req: NextRequest) {
  const b = await req.json();
  const base = `https://res.cloudinary.com/${VIDEO_CLOUD}/`;
  const url = String(b.url || ''), thumb = String(b.thumb || ''), orig = String(b.orig || '');
  if (!url.startsWith(base) || !thumb.startsWith(base) || (orig && !orig.startsWith(base))) return fail('Bad video link', 400);
  const meta = b.meta || {};
  const stamp = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const entry: GalleryPhoto = {
    type: 'video',
    id: stamp, file: clean(b.publicId, 200), url, thumb,
    eventId: clean(meta.eventId, 40) || stamp,
    title: clean(meta.title), occasion: clean(meta.occasion, 60), theme: clean(meta.theme, 80), city: clean(meta.city, 60),
    eventDate: clean(meta.eventDate, 20), price: clean(meta.price, 20), notes: clean(meta.notes, 500),
    createdAt: Date.now(),
  };
  await mutateIndex(p => [...p, entry], `gallery index add video ${stamp}`);
  return NextResponse.json({ ok: true, photo: entry });
}

// Upload one photo (full size + small thumbnail) with its details
export async function POST(req: NextRequest) {
  if (!authed(req)) return fail('Wrong PIN', 401);
  if (!token()) return fail('GITHUB_TOKEN not set on server');
  try {
    if ((req.headers.get('content-type') || '').includes('application/json')) return await addVideo(req);
    const fd = await req.formData();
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
    const id = clean(new URL(req.url).searchParams.get('id'), 40);
    if (!id) return fail('id missing', 400);
    let removed: GalleryPhoto | undefined;
    const photos = await mutateIndex(p => { removed = p.find(x => x.id === id); return p.filter(x => x.id !== id); }, `gallery remove ${id}`);
    // Videos live on Cloudinary: only the gallery entry is removed here (delete the file there if needed)
    const r = removed as GalleryPhoto | undefined;
    if (r && r.type !== 'video') {
      await deleteFile(`public/gallery/img/${r.file}`);
      await deleteFile(`public/gallery/thumb/${r.file}`);
    }
    return NextResponse.json({ ok: true, photos });
  } catch (e) {
    return fail(e instanceof Error ? e.message : 'Unknown error');
  }
}
