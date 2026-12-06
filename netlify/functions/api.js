// The party on Netlify: every /api/* and /uploads/* request lands here (see netlify.toml).
// The game (core.js) is the same Express app the Node server runs; its state is one JSON blob in the
// "party" store and uploaded files live in the "uploads" store (Netlify Blobs: nothing to set up).
//
// Each request loads the latest state, runs the route, and saves only if the route changed something,
// with a conditional write (ETag): if another guest saved in between, the request runs again on the
// newer state, so no answer or join is ever lost.

const serverless = require('serverless-http');
const { getStore, connectLambda } = require('@netlify/blobs');
const core = require('../../core');

const PREFIX = '/.netlify/functions/api';
const UPLOAD_LIMIT = 4 * 1024 * 1024; // a function request or response tops out near 6 MB once encoded
const CHUNK = 2 * 1024 * 1024; // video is sent in pieces (phones ask for byte ranges)
const TYPES = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif', '.webp': 'image/webp', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime' };

let party = null;
let uploads = null;

core.configure({
  adminPin: process.env.ADMIN_PIN || process.env.HOST_PIN || '',
  uploadLimit: UPLOAD_LIMIT,
  files: {
    put: (name, buffer, type) => uploads.set(name, new Blob([buffer]), { metadata: { type } }),
    remove: (name) => uploads.delete(name),
    seedFrom: () => false, // images/ is not in the repo: copy the party up with tools/push_to_site.js
  },
});

const runApp = serverless(core.app);

const reply = (statusCode, body, headers = {}) => ({
  statusCode,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers },
  body: JSON.stringify(body),
});

async function serveUpload(name, headers) {
  const got = await uploads.getWithMetadata(name, { type: 'arrayBuffer' });
  if (!got) return reply(404, { error: 'No such file.' });
  const buf = Buffer.from(got.data);
  const ext = (name.match(/\.\w+$/) || [''])[0].toLowerCase();
  const type = (got.metadata && got.metadata.type) || TYPES[ext] || 'application/octet-stream';
  const video = type.startsWith('video/');
  const base = {
    'Content-Type': type,
    'Accept-Ranges': 'bytes',
    // File names never repeat, so a file never changes. Video stays out of the shared cache
    // because its byte-range answers must not be mixed up.
    'Cache-Control': video ? 'private, max-age=604800' : 'public, max-age=31536000, immutable',
    ...(video ? {} : { 'Netlify-CDN-Cache-Control': 'public, max-age=31536000, immutable, durable' }),
  };
  const total = buf.length;
  const m = /^bytes=(\d*)-(\d*)$/.exec(String(headers.range || '').trim());
  if (m && (m[1] || m[2])) {
    let start = m[1] ? Number(m[1]) : Math.max(0, total - Number(m[2]));
    let end = m[1] && m[2] ? Number(m[2]) : total - 1;
    if (start >= total || end < start) return { statusCode: 416, headers: { 'Content-Range': `bytes */${total}` }, body: '' };
    end = Math.min(end, total - 1, start + CHUNK - 1);
    return {
      statusCode: 206,
      headers: { ...base, 'Content-Range': `bytes ${start}-${end}/${total}`, 'Content-Length': String(end - start + 1) },
      body: buf.subarray(start, end + 1).toString('base64'),
      isBase64Encoded: true,
    };
  }
  return { statusCode: 200, headers: { ...base, 'Content-Length': String(total) }, body: buf.toString('base64'), isBase64Encoded: true };
}

exports.handler = async (event, context) => {
  connectLambda(event);
  party = getStore({ name: 'party', consistency: 'strong' });
  uploads = getStore({ name: 'uploads', consistency: 'strong' });

  let p = event.path || '/';
  if (p.startsWith(PREFIX)) p = p.slice(PREFIX.length) || '/';
  event = { ...event, path: p };
  const headers = Object.fromEntries(Object.entries(event.headers || {}).map(([k, v]) => [k.toLowerCase(), v]));

  if (event.httpMethod === 'GET' && p.startsWith('/uploads/')) {
    return serveUpload(decodeURIComponent(p.slice('/uploads/'.length)).replace(/[\\/]/g, ''), headers);
  }

  // Every phone asks for the version every few seconds: answer from the blob's metadata (no state
  // load), and let the CDN reuse the answer for 2 seconds. A scheduled round that is due falls
  // through to the full path below, which opens it.
  if (event.httpMethod === 'GET' && p === '/api/version') {
    const meta = await party.getMetadata('state');
    const due = meta && meta.metadata.nextReleaseAt && meta.metadata.nextReleaseAt <= Date.now();
    if (meta && !due) {
      return reply(200, { version: meta.metadata.version }, { 'Cache-Control': 'no-cache', 'Netlify-CDN-Cache-Control': 'public, max-age=2' });
    }
  }

  for (let attempt = 0; attempt < 8; attempt++) {
    const got = await party.getWithMetadata('state', { type: 'json' });
    core.setState(core.upgradeState(got && got.data));
    core.applySchedule();
    const res = await runApp(event, context);
    if (!core.isDirty() && got) return res;
    const s = core.getState();
    const metadata = { version: s.version, nextReleaseAt: core.nextReleaseAt() };
    const w = await party.setJSON('state', s, got ? { metadata, onlyIfMatch: got.etag } : { metadata, onlyIfNew: true });
    if (w.modified) return res;
    // Someone else saved first: run the request again on their state.
    await new Promise((r) => setTimeout(r, 20 + Math.random() * 60 * (attempt + 1)));
  }
  return reply(503, { error: 'The case file is busy. Please try again.' });
};
