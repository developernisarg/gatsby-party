// The party on Netlify: every /api/* and /uploads/* request lands here (config.path below).
// The game (core.js) is the same Express app the Node server runs; its state is one JSON blob in the
// "party" store and uploaded files live in the "uploads" store (Netlify Blobs: nothing to set up).
//
// This is a current-style Netlify function (a web Request in, a Response out). The older Lambda style
// cannot read Blobs with strong consistency (every call failed with BlobsConsistencyError), and the
// game needs strong reads: each request loads the latest state, runs the route, and saves only if the
// route changed something, with a conditional write (ETag). If another guest saved in between, the
// request runs again on the newer state, so no answer or join is ever lost.
//
// Built for 40+ phones at once:
// - every phone asks for the version every 3 s; the CDN answers most of those (2 s cache);
// - files over 2 MB are kept in 2 MB pieces, so a phone asking for part of a video reads one piece,
//   not the whole file, and files bigger than one request can be copied up piece by piece;
// - when many guests save at the same moment, a request keeps retrying on the newest state for up to
//   8 seconds (the page tries again itself after that).

import { getStore } from '@netlify/blobs';
import serverless from 'serverless-http';
import core from '../../core.js';

const UPLOAD_LIMIT = 4 * 1024 * 1024; // a function request tops out near 6 MB
const CHUNK = 2 * 1024 * 1024; // files are kept, and sent, in pieces of this size
const RETRY_FOR_MS = 8000;
const TYPES = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif', '.webp': 'image/webp', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime' };

let party = null;
let uploads = null;

// A file over CHUNK is stored as its pieces ("<name>~0", "<name>~1", ...) plus an empty "<name>"
// whose metadata says how to put it back together.
const piece = (name, i) => `${name}~${i}`;

async function putFile(name, buffer, type) {
  if (buffer.length <= CHUNK) return uploads.set(name, new Blob([buffer]), { metadata: { type } });
  const parts = Math.ceil(buffer.length / CHUNK);
  for (let i = 0; i < parts; i++) await uploads.set(piece(name, i), new Blob([buffer.subarray(i * CHUNK, (i + 1) * CHUNK)]));
  return uploads.set(name, new Blob([]), { metadata: { type, size: buffer.length, chunk: CHUNK, parts } });
}

// One piece of a file sent in several requests (tools/push_to_site.js); the last piece makes it visible.
async function putFilePart(name, buffer, type, { part, parts, size, chunk }) {
  if (parts === 1) return uploads.set(name, new Blob([buffer]), { metadata: { type } });
  await uploads.set(piece(name, part), new Blob([buffer]));
  if (part === parts - 1) await uploads.set(name, new Blob([]), { metadata: { type, size, chunk, parts } });
}

async function removeFile(name) {
  const meta = await uploads.getMetadata(name);
  const parts = (meta && meta.metadata && meta.metadata.parts) || 0;
  for (let i = 0; i < parts; i++) await uploads.delete(piece(name, i));
  await uploads.delete(name);
}

core.configure({
  adminPin: process.env.ADMIN_PIN || process.env.HOST_PIN || '',
  uploadLimit: UPLOAD_LIMIT,
  files: {
    put: putFile,
    putPart: putFilePart,
    remove: removeFile,
    seedFrom: () => false, // images/ is not in the repo: copy the party up with tools/push_to_site.js
  },
});

const runApp = serverless(core.app);

const json = (status, body, headers = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers } });

async function serveUpload(name, headers) {
  const got = await uploads.getWithMetadata(name, { type: 'arrayBuffer' });
  if (!got) return json(404, { error: 'No such file.' });
  const meta = got.metadata || {};
  const parts = meta.parts || 0;
  const chunk = meta.chunk || CHUNK;
  const total = parts ? meta.size : got.data.byteLength;
  const ext = (name.match(/\.\w+$/) || [''])[0].toLowerCase();
  const type = meta.type || TYPES[ext] || 'application/octet-stream';
  const video = type.startsWith('video/');
  const base = {
    'Content-Type': type,
    'Accept-Ranges': 'bytes',
    // File names never repeat, so a file never changes. Video stays out of the shared cache
    // because its byte-range answers must not be mixed up.
    'Cache-Control': video ? 'private, max-age=604800' : 'public, max-age=31536000, immutable',
    ...(video ? {} : { 'Netlify-CDN-Cache-Control': 'public, max-age=31536000, immutable, durable' }),
  };
  // The bytes from..to (inclusive), never past the end of the piece that holds "from".
  const read = async (from, to) => {
    if (!parts) return Buffer.from(got.data).subarray(from, to + 1);
    const i = Math.floor(from / chunk);
    const buf = Buffer.from(await uploads.get(piece(name, i), { type: 'arrayBuffer' }));
    return buf.subarray(from - i * chunk, Math.min(to, (i + 1) * chunk - 1) - i * chunk + 1);
  };

  const m = /^bytes=(\d*)-(\d*)$/.exec(String(headers.range || '').trim());
  if (m && (m[1] || m[2])) {
    const start = m[1] ? Number(m[1]) : Math.max(0, total - Number(m[2]));
    const end = m[1] && m[2] ? Math.min(Number(m[2]), total - 1) : total - 1;
    if (start >= total || end < start) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${total}` } });
    const body = await read(start, Math.min(end, start + CHUNK - 1));
    return new Response(body, { status: 206, headers: { ...base, 'Content-Range': `bytes ${start}-${start + body.length - 1}/${total}` } });
  }
  if (!parts) return new Response(Buffer.from(got.data), { status: 200, headers: base });
  // The whole of a file kept in pieces: send the pieces one after another.
  let i = 0;
  const stream = new ReadableStream({
    async pull(ctrl) {
      if (i >= parts) return ctrl.close();
      ctrl.enqueue(new Uint8Array(await read(i * chunk, (i + 1) * chunk - 1)));
      i += 1;
    },
  });
  return new Response(stream, { status: 200, headers: { ...base, 'Content-Length': String(total) } });
}

// The Express app runs through serverless-http, which takes and gives Lambda-style objects.
function toEvent(req, url, headers, body, ip) {
  const multi = {};
  for (const [k, v] of url.searchParams) (multi[k] ||= []).push(v);
  return {
    httpMethod: req.method,
    path: url.pathname,
    headers,
    multiValueQueryStringParameters: multi,
    body: body ? body.toString('base64') : '',
    isBase64Encoded: !!body,
    requestContext: { identity: { sourceIp: ip || '' } },
  };
}

function toResponse(res) {
  const h = new Headers();
  for (const [k, v] of Object.entries(res.headers || {})) if (v !== undefined) h.set(k, String(v));
  for (const [k, vs] of Object.entries(res.multiValueHeaders || {})) {
    h.delete(k);
    for (const v of vs) h.append(k, String(v));
  }
  h.delete('content-length'); // the Response works it out from the body
  const empty = res.statusCode === 204 || res.statusCode === 304 || res.body === undefined || res.body === null || res.body === '';
  const body = empty ? null : res.isBase64Encoded ? Buffer.from(res.body, 'base64') : res.body;
  return new Response(body, { status: res.statusCode, headers: h });
}

export default async (req, context) => {
  party = getStore({ name: 'party', consistency: 'strong' });
  uploads = getStore({ name: 'uploads', consistency: 'strong' });

  const url = new URL(req.url);
  const p = url.pathname;
  const headers = {};
  for (const [k, v] of req.headers) headers[k.toLowerCase()] = v;

  if (req.method === 'GET' && p.startsWith('/uploads/')) {
    return serveUpload(decodeURIComponent(p.slice('/uploads/'.length)).replace(/[\\/~]/g, ''), headers);
  }

  // Every phone asks for the version every few seconds: answer from the blob's metadata (no state
  // load), and let the CDN reuse the answer for 2 seconds. A scheduled round that is due falls
  // through to the full path below, which opens it.
  if (req.method === 'GET' && p === '/api/version') {
    const meta = await party.getMetadata('state');
    const due = meta && meta.metadata.nextReleaseAt && meta.metadata.nextReleaseAt <= Date.now();
    if (meta && !due) {
      return json(200, { version: meta.metadata.version }, { 'Cache-Control': 'no-cache', 'Netlify-CDN-Cache-Control': 'public, max-age=2' });
    }
  }

  const body = req.method === 'GET' || req.method === 'HEAD' ? null : Buffer.from(await req.arrayBuffer());
  const event = toEvent(req, url, headers, body && body.length ? body : null, context && context.ip);
  return exclusive(() => runOnState(event));
};

// The game keeps one state in memory, so requests that reach the same copy of this function take
// turns (copies on other servers are kept apart by the conditional write below).
let queue = Promise.resolve();
function exclusive(fn) {
  const run = queue.then(fn, fn);
  queue = run.catch(() => {});
  return run;
}

async function runOnState(event) {
  const until = Date.now() + RETRY_FOR_MS;
  for (let attempt = 0; ; attempt++) {
    const got = await party.getWithMetadata('state', { type: 'json' });
    core.setState(core.upgradeState(got && got.data));
    core.applySchedule();
    const res = await runApp(event, {});
    if (!core.isDirty() && got) return toResponse(res);
    const s = core.getState();
    const metadata = { version: s.version, nextReleaseAt: core.nextReleaseAt() };
    const w = await party.setJSON('state', s, got ? { metadata, onlyIfMatch: got.etag } : { metadata, onlyIfNew: true });
    if (w.modified) return toResponse(res);
    // Someone else saved first: wait a little (longer each time, at random so the waiting requests
    // spread out), then run the request again on their state.
    if (Date.now() > until) break;
    await new Promise((r) => setTimeout(r, Math.random() * Math.min(400, 25 * 2 ** Math.min(attempt, 4))));
  }
  return json(503, { error: 'The case file is busy. Please try again.', busy: true });
}

export const config = { path: ['/api/*', '/uploads/*'] };
