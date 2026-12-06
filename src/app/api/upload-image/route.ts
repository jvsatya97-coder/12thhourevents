import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs'; // needs Buffer, not edge

const GH_OWNER = 'jvsatya97-coder';
const GH_REPO  = '12thhourevents';
const GH_BRANCH = 'main';

// jsDelivr serves GitHub files at the edge within ~2-3 seconds of a commit.
// This means uploaded images are live almost immediately — no Netlify deploy needed.
// URL format: https://cdn.jsdelivr.net/gh/<owner>/<repo>@<branch>/public/products/<file>
const JSDELIVR_BASE = `https://cdn.jsdelivr.net/gh/${GH_OWNER}/${GH_REPO}@${GH_BRANCH}/public/products`;

/**
 * POST /api/upload-image
 * Body: multipart/form-data with field "file" (image)
 * Returns: { ok: true, url: "/products/abc123.webp" }
 *
 * Commits the image into public/products/ on GitHub so Netlify serves
 * it as a static file. Requires GITHUB_TOKEN env var (fine-grained PAT
 * with Contents: read+write on this repo).
 */
export async function POST(req: NextRequest) {
  const token = process.env.GITHUB_TOKEN;
  if (!token) {
    return NextResponse.json({ ok: false, error: 'GITHUB_TOKEN not set on server' }, { status: 500 });
  }

  try {
    const formData = await req.formData();
    const file = formData.get('file') as File | null;
    if (!file) {
      return NextResponse.json({ ok: false, error: 'No file provided' }, { status: 400 });
    }

    // Read file bytes
    const arrayBuf = await file.arrayBuffer();
    const inputBuf = Buffer.from(arrayBuf);

    // Convert to WebP using sharp (available in Netlify Node environment)
    // If sharp is not available, fall back to storing the original
    let webpBuf: Buffer;
    let ext = 'webp';
    try {
      const sharp = (await import('sharp')).default;
      webpBuf = await sharp(inputBuf)
        .resize(800, 800, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 82 })
        .toBuffer();
    } catch {
      // sharp not available — store original as-is
      webpBuf = inputBuf;
      const mime = file.type || '';
      if (mime.includes('png'))  ext = 'png';
      else if (mime.includes('jpg') || mime.includes('jpeg')) ext = 'jpg';
      else ext = 'webp';
    }

    // Generate a filename: timestamp + random suffix (matches existing naming style)
    const rand = Math.random().toString(36).slice(2, 10);
    const ts   = Date.now().toString(36);
    const filename = `${ts}${rand}.${ext}`;
    const ghPath   = `public/products/${filename}`;

    // Base64-encode for GitHub Contents API
    const base64 = webpBuf.toString('base64');

    // Commit to GitHub via Contents API
    const ghUrl = `https://api.github.com/repos/${GH_OWNER}/${GH_REPO}/contents/${ghPath}`;
    const ghRes = await fetch(ghUrl, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        'User-Agent': '12HEServer/1.0',
        Accept: 'application/vnd.github+json',
      },
      body: JSON.stringify({
        message: `upload product image ${filename} [skip netlify]`,
        content: base64,
        branch: GH_BRANCH,
      }),
    });

    if (!ghRes.ok) {
      const err = await ghRes.text();
      return NextResponse.json({ ok: false, error: `GitHub error ${ghRes.status}: ${err}` }, { status: 502 });
    }

    // Return jsDelivr CDN URL — live within ~2-3 seconds of the GitHub commit.
    // jsDelivr caches GitHub content at the edge globally; no Netlify deploy needed.
    // The /products/<filename> local path also works after Netlify next deploys.
    const url = `${JSDELIVR_BASE}/${filename}`;
    return NextResponse.json({ ok: true, url });

  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}
