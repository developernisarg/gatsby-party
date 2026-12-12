// Copies this computer's party (data/state.json and the files in data/uploads) to a deployed site:
// the Netlify one or the Vercel one. Everything there is replaced. Guests are left behind unless --keep-guests.
//
// Usage (PowerShell):  $env:ADMIN_PIN = '<the site's host PIN>'; node tools/push_to_site.js https://your-site.netlify.app
//        (bash):       ADMIN_PIN=<pin> node tools/push_to_site.js https://your-site.netlify.app [--keep-guests]

const fs = require('fs');
const path = require('path');

const site = (process.argv.find((a) => /^https?:\/\//.test(a)) || '').replace(/\/+$/, '');
const keepGuests = process.argv.includes('--keep-guests');
const pin = process.env.ADMIN_PIN;
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(__dirname, '..', 'data');
const PIECE = 2 * 1024 * 1024; // files are sent in pieces of this size (Netlify keeps them so; Vercel joins them)
const TYPES = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif', '.webp': 'image/webp', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime' };

if (!site || !pin) {
  console.error('Usage: ADMIN_PIN=<pin> node tools/push_to_site.js https://your-site.netlify.app [--keep-guests]');
  process.exit(1);
}

async function call(url, opts) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(site + url, { ...opts, headers: { 'x-admin-pin': pin, ...opts.headers } });
      const body = await r.json().catch(() => ({}));
      if (r.ok) return body;
      if (r.status < 500 || i >= 3) throw new Error(`${url}: ${r.status} ${body.error || ''}`);
    } catch (e) {
      if (i >= 3 || /: 4\d\d /.test(e.message)) throw e;
    }
    await new Promise((res) => setTimeout(res, 1000 * (i + 1)));
  }
}

(async () => {
  const state = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'state.json'), 'utf8'));
  if (!keepGuests) {
    state.players = [];
    state.answers = {};
    state.overrides = {};
    state.loves = {};
  }
  const urls = new Set();
  const walk = (m) => {
    if (!m) return;
    if (m.type === 'gallery') return (m.items || []).forEach(walk);
    if (m.url) urls.add(m.url);
  };
  state.rounds.forEach((r) => r.tiles.forEach((t) => walk(t.media)));
  state.photos.forEach((p) => urls.add(p.url));

  const names = [...urls].filter((u) => u.startsWith('/uploads/')).map((u) => path.basename(u));
  let i = 0;
  for (const n of names) {
    const buf = fs.readFileSync(path.join(DATA_DIR, 'uploads', n));
    const type = TYPES[path.extname(n).toLowerCase()] || 'application/octet-stream';
    const parts = Math.max(1, Math.ceil(buf.length / PIECE));
    for (let k = 0; k < parts; k++) {
      const q = parts > 1 ? `?part=${k}&parts=${parts}&size=${buf.length}&chunk=${PIECE}` : '';
      await call(`/api/admin/import/file/${encodeURIComponent(n)}${q}`, {
        method: 'PUT',
        headers: { 'Content-Type': type },
        body: buf.subarray(k * PIECE, (k + 1) * PIECE),
      });
    }
    console.log(`  ${++i}/${names.length}  ${n}  (${(buf.length / 1048576).toFixed(1)} MB)`);
  }
  await call('/api/admin/import/state', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(state) });
  console.log(`Done: ${names.length} files and the case are on ${site}${keepGuests ? '' : ' (no guests yet)'}.`);
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
