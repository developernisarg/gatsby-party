// The party on Vercel: vercel.json sends every /api/* and /uploads/* request here. The game (core.js)
// is the same Express app the Node server and the Netlify function run.
//
// Where things are kept (both added from the Vercel project's Storage tab, nothing else to set up):
// - the party itself (one JSON) in Upstash Redis. Each request loads the latest state, runs the route,
//   and saves only if the route changed something, with a compare-and-set (a small Lua script), so if
//   another guest saved in between, the request runs again on the newer state and nothing is lost;
// - uploaded photos and videos in Vercel Blob (public). /uploads/<name> answers with a redirect to the
//   file there, so phones load pictures and video straight from Blob's CDN (video seeking included).
//
// Built for 40+ phones at once, like the Netlify function: the version check every phone makes every
// 3 s reads one small key and the CDN reuses the answer for 2 s; saves at the same moment retry on the
// newest state for up to 8 s (the page tries again itself after that).

import { put, del } from '@vercel/blob';
import { Redis } from '@upstash/redis';
import serverless from 'serverless-http';
import core from '../core.js';

const UPLOAD_LIMIT = 4 * 1024 * 1024; // a Vercel function request tops out at 4.5 MB
const RETRY_FOR_MS = 8000;
const KEY = { state: 'gatsby:state', meta: 'gatsby:meta', files: 'gatsby:files', pieces: 'gatsby:pieces' };

// The stores' settings, under whatever prefix Vercel gave them when they were connected
// (KV_REST_API_URL, UPSTASH_REDIS_REST_URL, MYSTORE_KV_REST_API_URL, ...).
const envKey = (suffix) => Object.keys(process.env).find((k) => (k === suffix || k.endsWith('_' + suffix)) && process.env[k]);
const redisUrlKey = envKey('UPSTASH_REDIS_REST_URL') || envKey('KV_REST_API_URL');
const redisTokenKey = redisUrlKey && redisUrlKey.replace(/_URL$/, '_TOKEN');
const blobTokenKey = envKey('BLOB_READ_WRITE_TOKEN');
const blobStoreKey = envKey('BLOB_STORE_ID'); // newer Blob stores: no token, the function signs in with Vercel's OIDC
const storeSettings = () => Object.keys(process.env).filter((k) => /REDIS|KV_|BLOB|UPSTASH/i.test(k)).sort().join(', ') || 'none';

// What is missing, in words for the host (names of settings only, never their values).
const SETUP = {
  redis: !redisUrlKey || !process.env[redisTokenKey]
    ? `Setup: this Vercel project has no Upstash for Redis database connected. In the project: Storage > Upstash for Redis > Connect (keep the suggested prefix), then Deployments > Redeploy. (Store settings this deployment has: ${storeSettings()}.)`
    : null,
  blob: !blobTokenKey && !blobStoreKey
    ? `Setup: this Vercel project has no Blob store connected, so files cannot be saved. In the project: Storage > Blob > Connect, then Deployments > Redeploy. (Store settings this deployment has: ${storeSettings()}.)`
    : null,
};
const setupError = (msg) => Object.assign(new Error(msg), { setup: true });
if (SETUP.redis || SETUP.blob) {
  console.error([SETUP.redis, SETUP.blob].filter(Boolean).join(' '));
}

const redis = SETUP.redis ? null : new Redis({
  url: process.env[redisUrlKey],
  token: process.env[redisTokenKey],
  automaticDeserialization: false, // the state and its stamp are compared and stored as exact strings
});
// How the Blob calls sign in: the store's read-write token, or (newer stores) its id plus Vercel's OIDC.
const blobAuth = () => {
  if (blobTokenKey) return { token: process.env[blobTokenKey] };
  if (blobStoreKey) return { storeId: process.env[blobStoreKey] };
  throw setupError(SETUP.blob);
};

// Both keys read on the primary (a script always runs there), so a save never starts from an old copy.
const READ = "return { redis.call('GET', KEYS[1]), redis.call('GET', KEYS[2]) }";
// Saves only if the stamp is still the one this request read ('' = nothing saved yet).
const SAVE = `
if (redis.call('GET', KEYS[2]) or '') ~= ARGV[1] then return 0 end
redis.call('SET', KEYS[1], ARGV[2])
redis.call('SET', KEYS[2], ARGV[3])
return 1`;

// ---------- files ----------

const blobOpts = (type) => ({ access: 'public', contentType: type, addRandomSuffix: false, allowOverwrite: true, ...blobAuth() });

async function putFile(name, buffer, type) {
  const b = await put(`uploads/${name}`, buffer, { ...blobOpts(type), multipart: buffer.length > 8 * 1024 * 1024 });
  await redis.hset(KEY.files, { [name]: b.url });
}

// tools/push_to_site.js sends files over 2 MB in pieces (one request each): keep each piece, and when the
// last one arrives put the file back together as one blob and drop the pieces.
const piece = (name, i) => `${name}~${i}`;

async function putFilePart(name, buffer, type, { part, parts, size }) {
  if (parts === 1) return putFile(name, buffer, type);
  if (part < parts - 1) {
    const b = await put(`pieces/${piece(name, part)}`, buffer, blobOpts('application/octet-stream'));
    await redis.hset(KEY.pieces, { [piece(name, part)]: b.url });
    return;
  }
  const keys = Array.from({ length: parts - 1 }, (_, i) => piece(name, i));
  const urls = await Promise.all(keys.map((k) => redis.hget(KEY.pieces, k)));
  const bufs = [];
  for (const [i, u] of urls.entries()) {
    const r = u ? await fetch(u, { cache: 'no-store' }) : null;
    if (!r || !r.ok) throw Object.assign(new Error(`Piece ${i + 1} of ${name} is missing: send the file again.`), { status: 400 });
    bufs.push(Buffer.from(await r.arrayBuffer()));
  }
  bufs.push(buffer);
  const whole = Buffer.concat(bufs);
  if (whole.length !== size) throw Object.assign(new Error(`${name} came out ${whole.length} bytes, not ${size}: send it again.`), { status: 400 });
  await putFile(name, whole, type);
  await del(urls, blobAuth()).catch(() => {});
  await redis.hdel(KEY.pieces, ...keys);
}

async function removeFile(name) {
  const url = await redis.hget(KEY.files, name);
  if (url) await del(url, blobAuth());
  await redis.hdel(KEY.files, name);
}

core.configure({
  adminPin: process.env.ADMIN_PIN || process.env.HOST_PIN || '',
  uploadLimit: UPLOAD_LIMIT,
  files: {
    put: putFile,
    putPart: putFilePart,
    // Vercel stops the function once the answer is sent, so a removal is only noted here and done
    // before answering, after the state that no longer lists the file has been saved.
    remove: (name) => { toRemove.push(name); },
    seedFrom: () => false, // images/ is not in the repo: copy the party up with tools/push_to_site.js
  },
});

const runApp = serverless(core.app);

const json = (status, body, headers = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers } });

async function serveUpload(name) {
  const url = await redis.hget(KEY.files, name);
  if (!url) return json(404, { error: 'No such file.' });
  // File names never repeat, so where a file lives never changes: the CDN keeps the redirect.
  return new Response(null, {
    status: 302,
    headers: { Location: url, 'Cache-Control': 'public, max-age=86400', 'Vercel-CDN-Cache-Control': 'public, max-age=31536000' },
  });
}

// ---------- requests ----------

// The Express app runs through serverless-http, which takes and gives Lambda-style objects.
function toEvent(req, url, headers, body) {
  const multi = {};
  for (const [k, v] of url.searchParams) (multi[k] ||= []).push(v);
  return {
    httpMethod: req.method,
    path: url.pathname,
    headers,
    multiValueQueryStringParameters: multi,
    body: body ? body.toString('base64') : '',
    isBase64Encoded: !!body,
    requestContext: { identity: { sourceIp: String(headers['x-forwarded-for'] || '').split(',')[0].trim() } },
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

async function handle(req) {
  try {
    if (SETUP.redis) return json(500, { error: SETUP.redis });
    return await route(req);
  } catch (e) {
    console.error(e);
    if (e.setup) return json(500, { error: e.message });
    // A database that refuses or cannot be reached: say so (never the details, which can hold party data).
    if (/upstash|fetch failed|ENOTFOUND|unauthorized|WRONGPASS/i.test(`${e.name} ${e.message}`)) {
      return json(500, { error: 'The party\'s database (Upstash for Redis) did not answer. Check its connection in the Vercel project\'s Storage tab, then redeploy.' });
    }
    return json(500, { error: 'Something went wrong. Try again.' });
  }
}

async function route(req) {
  const url = new URL(req.url);
  const p = url.pathname;
  const headers = {};
  for (const [k, v] of req.headers) headers[k.toLowerCase()] = v;

  if (req.method === 'GET' && p.startsWith('/uploads/')) {
    return serveUpload(decodeURIComponent(p.slice('/uploads/'.length)).replace(/[\\/~]/g, ''));
  }

  // Every phone asks for the version every few seconds: answer from the stamp alone (no state load),
  // and let the CDN reuse the answer for 2 seconds. A scheduled round that is due falls through to the
  // full path below, which opens it.
  if (req.method === 'GET' && p === '/api/version') {
    const raw = await redis.get(KEY.meta);
    const meta = raw ? JSON.parse(raw) : null;
    const due = meta && meta.nextReleaseAt && meta.nextReleaseAt <= Date.now();
    if (meta && !due) {
      return json(200, { version: meta.version }, { 'Cache-Control': 'no-cache', 'Vercel-CDN-Cache-Control': 'public, max-age=2' });
    }
  }

  const body = req.method === 'GET' || req.method === 'HEAD' ? null : Buffer.from(await req.arrayBuffer());
  return exclusive(() => runOnState(toEvent(req, url, headers, body && body.length ? body : null)));
}

// The game keeps one state in memory, so requests that reach the same copy of this function take
// turns (copies on other servers are kept apart by the compare-and-set below).
let queue = Promise.resolve();
function exclusive(fn) {
  const run = queue.then(fn, fn);
  queue = run.catch(() => {});
  return run;
}

let toRemove = []; // files the request being run has let go of

async function removeNoted() {
  const names = toRemove;
  toRemove = [];
  await Promise.allSettled(names.map(removeFile));
}

async function runOnState(event) {
  const until = Date.now() + RETRY_FOR_MS;
  for (let attempt = 0; ; attempt++) {
    toRemove = [];
    const [raw, stamp] = await redis.eval(READ, [KEY.state, KEY.meta], []);
    core.setState(core.upgradeState(raw ? JSON.parse(raw) : null));
    core.applySchedule();
    const res = await runApp(event, {});
    if (!core.isDirty() && raw) {
      await removeNoted();
      return toResponse(res);
    }
    const s = core.getState();
    const meta = JSON.stringify({ version: s.version, nextReleaseAt: core.nextReleaseAt(), rev: crypto.randomUUID() });
    const saved = await redis.eval(SAVE, [KEY.state, KEY.meta], [stamp || '', JSON.stringify(s), meta]);
    if (Number(saved) === 1) {
      await removeNoted();
      return toResponse(res);
    }
    // Someone else saved first: wait a little (longer each time, at random so the waiting requests
    // spread out), then run the request again on their state.
    if (Date.now() > until) break;
    await new Promise((r) => setTimeout(r, Math.random() * Math.min(400, 25 * 2 ** Math.min(attempt, 4))));
  }
  toRemove = []; // nothing was saved, so the files are still in use
  return json(503, { error: 'The case file is busy. Please try again.', busy: true });
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;
export const HEAD = handle;
export const OPTIONS = handle;
