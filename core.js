// The game itself: state, scoring and every API route. Storage is plugged in by the runtime:
// server.js (a Node server with files on disk) or netlify/functions/api.mjs (Netlify Blobs).

const express = require('express');
const multer = require('multer');
const crypto = require('crypto');
const path = require('path');

const SCHEMA = 2;

// Set by the runtime with configure().
let files = null; // { put(name, buffer, mime), putPart(name, buffer, mime, {part, parts, size, chunk}), remove(name), seedFrom(srcPath, name) -> bool }
let adminPin = '';
let uploadLimit = 500 * 1024 * 1024;
let onChange = () => {};
let state = null;
let dirty = false;

function configure(opts) {
  files = opts.files;
  adminPin = opts.adminPin ? String(opts.adminPin) : '';
  if (opts.uploadLimit) uploadLimit = opts.uploadLimit;
  if (opts.onChange) onChange = opts.onChange;
}

const newId = () => crypto.randomBytes(6).toString('hex');
const now = () => Date.now();
const clean = (s, max) => String(s ?? '').trim().slice(0, max);
const normalize = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const roman = (n) => ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'][n] || String(n);

// ---------- persistence ----------

// A seed media entry with 'from' is a file in the app folder, copied into the uploads folder.
function seedMedia(m) {
  if (!m) return null;
  if (m.type === 'gallery') {
    const items = (m.items || []).map(seedMedia).filter(Boolean);
    return items.length ? { type: 'gallery', items } : null;
  }
  if (m.from) {
    if (!files.seedFrom(path.join(__dirname, m.from), path.basename(m.url))) return null;
  }
  return { type: m.type, url: m.url };
}

function seedState() {
  try { delete require.cache[require.resolve('./seed')]; } catch {}
  const seed = require('./seed');
  return {
    schema: SCHEMA,
    caseInfo: { ...seed.caseInfo },
    settings: {},
    rounds: seed.rounds.map((r, i) => ({
      id: newId(),
      number: i + 1,
      title: r.title,
      tagline: r.tagline || '',
      questionsTitle: r.questionsTitle || '', // heading of the round's card on the Answers page
      released: false,
      releasedAt: null,
      releaseAt: null,
      locked: false,
      timerMins: DEFAULT_TIMER_MINS, // the round's countdown, started when it is released
      endsAt: null, // when the running countdown reaches zero (null: no countdown)
      tiles: r.tiles.map((t) => ({ id: newId(), label: t.label, title: t.title, text: t.text || '', media: seedMedia(t.media) })),
      questions: r.questions.map((q) => makeQuestion(q)),
    })),
    players: [],
    answers: {}, // playerId -> questionId -> { value, at }
    overrides: {}, // playerId -> questionId -> true | false  (host's ruling beats the auto-check)
    loves: {}, // playerId -> questionId -> true  (host loved the answer: the question's extra points)
    photos: [],
    announcements: [],
    version: 1,
  };
}

// Question types: text, choice (one of the options), multi (pick up to `max` of the options; no
// `max` means any number), match (a motive for each option picked in the multi question `source`).
function makeQuestion(q) {
  const options = (q.options || []).map((o) => clean(o, 120)).filter(Boolean);
  const type = q.type === 'multi' && options.length ? 'multi' : q.type === 'match' && q.source ? 'match' : options.length ? 'choice' : 'text';
  return {
    id: q.id || newId(),
    prompt: clean(q.prompt, 1000),
    type,
    options: type === 'match' ? [] : options,
    max: type === 'multi' ? Math.max(1, Math.min(options.length, parseInt(q.max, 10) || options.length)) : undefined,
    source: type === 'match' ? clean(q.source, 40) : undefined,
    // judge 'rules' (written answers): each accepted answer is a rule, not a text to equal (see ruleMatches).
    judge: (type === 'text' || type === 'match') && q.judge === 'rules' ? 'rules' : undefined,
    answers: (q.answers || []).map((a) => clean(a, q.judge === 'rules' ? 4000 : 200)).filter(Boolean),
    points: Math.max(0, Math.min(1000, parseInt(q.points, 10) || 0)),
    // A main question (whodunnit, motive) stays open until the last round closes; answering every
    // main question correctly marks a detective as having solved the case, ranked by time.
    main: !!q.main,
    // anyAnswer: the points go to any answer at all, with no accepted answer to match.
    // extra: points the host can add for an answer they love (the heart in the Answers table).
    anyAnswer: !!q.anyAnswer,
    // penalty (pick several): points taken off per wrong pick; the question's score can go below zero.
    penalty: type === 'multi' ? Math.max(0, Math.min(1000, parseInt(q.penalty, 10) || 0)) : 0,
    extra: Math.max(0, Math.min(1000, parseInt(q.extra, 10) || 0)),
  };
}

// A state saved by the first version of the app starts the new case fresh (its photos carry over).
function upgradeState(s) {
  if (!s) return seedState();
  if (s.schema === SCHEMA) return s;
  const fresh = seedState();
  if (Array.isArray(s.photos)) fresh.photos = s.photos;
  return fresh;
}

const getState = () => state;
function setState(s) {
  state = s;
  dirty = false;
}
const isDirty = () => dirty;
const clearDirty = () => { dirty = false; };

function changed() {
  state.version += 1;
  dirty = true;
  onChange(state.version);
}

function announce(kind, text) {
  state.announcements.push({ id: newId(), at: now(), kind, text });
  if (state.announcements.length > 200) state.announcements = state.announcements.slice(-200);
}

// ---------- rounds ----------

// Each round has a countdown (default 15 minutes) that starts when the host releases it. It only
// shows the time: reaching zero says "Time's up" and changes nothing else.
const DEFAULT_TIMER_MINS = 15;
const MAX_TIMER_MINS = 600;
const timerMinsOf = (r) => (Number.isFinite(r.timerMins) && r.timerMins > 0 ? r.timerMins : DEFAULT_TIMER_MINS);
const clampMins = (n, lo, hi) => Math.max(lo, Math.min(hi, Math.round(Number(n) * 10) / 10));

function releaseRound(r) {
  if (r.released) return;
  r.released = true;
  r.releasedAt = now();
  r.releaseAt = null;
  r.endsAt = now() + timerMinsOf(r) * 60000;
  announce('round', `Round ${roman(r.number)} is open: ${r.title}`);
}

// Scheduled releases: the runtime calls this every second (server) or before each request (Netlify).
function applySchedule() {
  let any = false;
  for (const r of state.rounds) {
    if (!r.released && r.releaseAt && r.releaseAt <= now()) {
      releaseRound(r);
      any = true;
    }
  }
  if (any) changed();
}
// The earliest scheduled release still to come (or null).
const nextReleaseAt = () => state.rounds.filter((r) => !r.released && r.releaseAt).reduce((m, r) => (m && m < r.releaseAt ? m : r.releaseAt), null);

// ---------- scoring ----------

function levenshtein(a, b) {
  if (Math.abs(a.length - b.length) > 1) return 2;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

// Case, spaces and punctuation never matter. Written answers of 5+ letters (no digits) forgive one typo.
function autoCorrect(q, value) {
  const v = normalize(value);
  if (!v || !q.answers.length) return false;
  return q.answers.some((a) => {
    const n = normalize(a);
    if (n === v) return true;
    return q.type === 'text' && n.length >= 5 && !/\d/.test(n) && levenshtein(n, v) <= 1;
  });
}

const parseList = (v) => { try { const a = JSON.parse(v); return Array.isArray(a) ? a.map(String) : []; } catch { return []; } };
const parseMap = (v) => { try { const o = JSON.parse(v); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch { return {}; } };

// Match questions: one accepted line per suspect, "Suspect: keyword / another keyword".
function matchKey(q) {
  return q.answers.map((line) => {
    const i = line.indexOf(':');
    return i < 0 ? null : { who: normalize(line.slice(0, i)), keys: line.slice(i + 1).split('/').map(normalize).filter(Boolean) };
  }).filter((x) => x && x.who && x.keys.length);
}

// ---------- written answers judged by rules (motives) ----------
// A rule is concept groups joined by " + ": every group must appear in the answer. A group lists
// alternatives joined by " | ", each a pattern (regular-expression syntax) that must start at a word.
// Example: "return | refund + cloth | outfit". The rules are the party's answer key: they live in its
// data (set from the host's private answer key), never in this code, and guests never receive them.
const ruleCache = new Map();
function compileRule(line) {
  if (!ruleCache.has(line)) {
    let groups = null;
    try {
      groups = line.split(' + ').map((g) => g.split(' | ').map((alt) => alt.trim()).filter(Boolean))
        .filter((g) => g.length).map((g) => new RegExp(`(?:^| )(?:${g.join('|')})`));
    } catch {
      groups = null; // a broken rule matches nothing
    }
    ruleCache.set(line, groups && groups.length ? groups : null);
  }
  return ruleCache.get(line);
}

// Lower case, letters and digits only, single spaces; "it's" -> "its".
const plainText = (s) => ` ${String(s ?? '').toLowerCase().replace(/['\u2019`]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim()} `;

// The longer words (or word starts) the rules use: an answer's word that starts one typo away from one
// of them is read as it ("anouncement" -> "announcement").
const vocabCache = new Map();
function vocabOf(rules) {
  const key = rules.join('\n');
  if (!vocabCache.has(key)) vocabCache.set(key, [...new Set(key.toLowerCase().match(/[a-z]{5,}/g) || [])]);
  return vocabCache.get(key);
}

// One letter wrong, missing, extra, or two neighbours swapped ("retrun").
function oneTypo(a, b) {
  if (levenshtein(a, b) <= 1) return true;
  if (a.length !== b.length) return false;
  const diff = [...a].map((c, i) => (c === b[i] ? -1 : i)).filter((i) => i >= 0);
  return diff.length === 2 && diff[1] === diff[0] + 1 && a[diff[0]] === b[diff[1]] && a[diff[1]] === b[diff[0]];
}

function readAnswer(value, rules) {
  const vocab = vocabOf(rules);
  const words = plainText(value).trim().split(' ').map((w) => {
    if (w.length < 5 || vocab.some((v) => w.startsWith(v))) return w;
    for (const v of vocab) {
      for (const cut of [v.length - 1, v.length, v.length + 1]) {
        if (cut >= 4 && cut <= w.length && oneTypo(v, w.slice(0, cut))) return v + w.slice(cut);
      }
    }
    return w;
  });
  // "...before the reveal" names when something happened, not what the person wanted to do.
  return ` ${words.join(' ')} `.replace(/ (before|ahead of|prior to|until|after) (the |his |her |their )?(\w+ )?(announcement|reveal|party|video|event|day|shower) /g, ' ');
}

function ruleMatches(rules, value) {
  if (!String(value ?? '').trim()) return false;
  const text = readAnswer(value, rules);
  return rules.some((line) => {
    const groups = compileRule(line);
    return !!groups && groups.every((re) => re.test(text));
  });
}

// Match questions judged by rules: "Suspect: rule" lines (several lines for one suspect: any may match).
function motiveKey(q) {
  const key = new Map();
  for (const line of q.answers) {
    const i = line.indexOf(':');
    if (i < 0) continue;
    const who = normalize(line.slice(0, i));
    if (!key.has(who)) key.set(who, []);
    key.get(who).push(line.slice(i + 1).trim());
  }
  return key;
}

const motiveOverrideKey = (qid, who) => `${qid}::${normalize(who)}`;

// Each motive a detective gave: the automatic verdict, the host's ruling (if any), and the result.
function motiveDetails(playerId, q, value) {
  const key = motiveKey(q);
  const out = [];
  for (const [who, text] of Object.entries(parseMap(value))) {
    if (!String(text).trim()) continue;
    const rules = key.get(normalize(who));
    const auto = !!rules && ruleMatches(rules, text);
    const o = state.overrides[playerId]?.[motiveOverrideKey(q.id, who)];
    const override = o === true || o === false ? o : null;
    out.push({ who, text: String(text), auto, override, right: override === null ? auto : override });
  }
  return out;
}

// Most points a question can give: per correct suspect / motive for multi and match questions.
function maxPoints(q) {
  if (q.anyAnswer) return q.points;
  if (q.type === 'multi') return q.answers.length * q.points;
  if (q.type === 'match') return (q.judge === 'rules' ? motiveKey(q).size : matchKey(q).length) * q.points;
  return q.points;
}

// Points before any ruling by the host.
function autoPoints(q, value) {
  if (!value) return 0;
  if (q.anyAnswer) {
    if (q.type === 'multi') return parseList(value).length ? q.points : 0;
    if (q.type === 'match') return Object.values(parseMap(value)).some((m) => String(m).trim()) ? q.points : 0;
    return String(value).trim() ? q.points : 0;
  }
  if (!q.answers.length) return 0;
  if (q.type === 'multi') {
    const ok = new Set(q.answers.map(normalize));
    let right = 0;
    let wrong = 0;
    for (const pick of parseList(value)) (ok.has(normalize(pick)) ? right++ : wrong++);
    return right * q.points - wrong * (q.penalty || 0); // can go below zero
  }
  if (q.type === 'match') {
    const given = {};
    for (const [k, v] of Object.entries(parseMap(value))) given[normalize(k)] = normalize(v);
    return matchKey(q).filter((m) => given[m.who] && m.keys.some((k) => given[m.who].includes(k))).length * q.points;
  }
  if (q.type === 'text' && q.judge === 'rules') return ruleMatches(q.answers, value) ? q.points : 0;
  return autoCorrect(q, value) ? q.points : 0;
}

// The host's ruling (accept = full points, reject = none) beats the automatic check.
function basePoints(playerId, q) {
  const o = state.overrides[playerId]?.[q.id];
  if (o === true) return maxPoints(q);
  if (o === false) return 0;
  const a = state.answers[playerId]?.[q.id];
  if (!a) return 0;
  // Motives one by one: each right one (by the rules, or by the host's ruling on it) earns the points.
  if (q.type === 'match' && q.judge === 'rules' && !q.anyAnswer) {
    return motiveDetails(playerId, q, a.value).filter((m) => m.right).length * q.points;
  }
  return autoPoints(q, a.value);
}

const loved = (playerId, q) => !!(q.extra && state.loves?.[playerId]?.[q.id]);

// On top of that, the question's extra points when the host loved the answer.
function questionPoints(playerId, q) {
  return basePoints(playerId, q) + (loved(playerId, q) ? q.extra : 0);
}

function verdict(playerId, q) {
  return questionPoints(playerId, q) > 0;
}

// The case closes when the last round is closed; until then the main questions stay open.
function caseClosed() {
  const last = state.rounds[state.rounds.length - 1];
  return !!last?.locked;
}

function questionLocked(r, q) {
  return q.main ? caseClosed() : r.locked;
}

// ---------- leaderboard ----------
// Every opened round's questions count. Highest total wins; a tie goes to the detective whose last
// point-earning answer came in first. Guests only ever see a copy the host released (names and
// totals), never which answers were right.
function standings() {
  const qs = state.rounds.filter((r) => r.released).flatMap((r) => r.questions);
  return state.players
    .map((p) => {
      const mine = state.answers[p.id] || {};
      let score = 0;
      let correctAt = 0;
      for (const q of qs) {
        const pts = questionPoints(p.id, q);
        score += pts; // wrong picks can take points off
        if (pts > 0) correctAt = Math.max(correctAt, mine[q.id]?.at || 0);
      }
      return { id: p.id, name: p.name, score, correctAt: correctAt || null };
    })
    .sort((a, b) => b.score - a.score || (a.correctAt || Infinity) - (b.correctAt || Infinity) || a.name.localeCompare(b.name));
}

function snapshotBoard() {
  state.board = { at: now(), rows: standings().map(({ id, name, score }) => ({ id, name, score })) };
}

// ---------- views ----------

function findPlayer(token) {
  return token ? state.players.find((p) => p.token === token) : null;
}

function publicState(player) {
  return {
    version: state.version,
    serverNow: now(),
    caseInfo: state.caseInfo,
    me: player ? { id: player.id, name: player.name } : null,
    caseClosed: caseClosed(),
    rounds: state.rounds.map((r) => ({
      id: r.id,
      number: r.number,
      title: r.title,
      tagline: r.tagline,
      questionsTitle: r.questionsTitle || '',
      released: r.released,
      releaseAt: r.releaseAt,
      locked: r.locked,
      timerMins: timerMinsOf(r),
      endsAt: r.released ? r.endsAt || null : null,
      tiles: r.released && player ? r.tiles : [],
      questions: r.released && player ? r.questions.map(({ answers, ...q }) => q) : [],
    })),
    // The released leaderboard: names and totals as the host released them, nothing else.
    leaderboard: state.board && player
      ? { at: state.board.at, rows: state.board.rows.map((r, i) => ({ rank: i + 1, name: r.name, score: r.score, me: r.id === player.id })) }
      : null,
    myAnswers: player ? state.answers[player.id] || {} : {},
    photos: player ? state.photos.slice().reverse() : [],
    announcements: state.announcements.slice(-20).reverse(),
  };
}

function adminState() {
  const grid = {};
  for (const p of state.players) {
    grid[p.id] = {};
    for (const r of state.rounds) {
      for (const q of r.questions) {
        const a = state.answers[p.id]?.[q.id];
        const o = state.overrides[p.id]?.[q.id];
        grid[p.id][q.id] = {
          value: a ? a.value : '',
          at: a ? a.at : null,
          auto: a ? autoPoints(q, a.value) > 0 : false,
          earned: questionPoints(p.id, q),
          max: maxPoints(q) + q.extra,
          love: loved(p.id, q),
          override: o === true || o === false ? o : null,
        };
        if (a && q.type === 'match' && q.judge === 'rules' && !q.anyAnswer) grid[p.id][q.id].motives = motiveDetails(p.id, q, a.value);
        if (a && q.type === 'multi' && q.answers.length) {
          const ok = new Set(q.answers.map(normalize));
          grid[p.id][q.id].picks = parseList(a.value).map((pick) => ({ pick, right: ok.has(normalize(pick)) }));
        }
        if (a && q.type === 'choice' && q.answers.length) grid[p.id][q.id].auto = autoCorrect(q, a.value);
      }
    }
  }
  return {
    version: state.version,
    serverNow: now(),
    caseInfo: state.caseInfo,
    settings: state.settings,
    caseClosed: caseClosed(),
    rounds: state.rounds,
    players: state.players.map(({ token, ...p }) => p),
    grid,
    standings: standings(),
    board: state.board || null,
    photos: state.photos.slice().reverse(),
    announcements: state.announcements.slice(-40).reverse(),
  };
}

// ---------- uploads ----------

const IMAGE_TYPES = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/gif': '.gif', 'image/webp': '.webp' };
const VIDEO_TYPES = { 'video/mp4': '.mp4', 'video/webm': '.webm', 'video/quicktime': '.mov' };

function makeUpload(types, maxFiles) {
  return (field) => multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: uploadLimit, files: maxFiles },
    fileFilter: (req, file, cb) => cb(null, Boolean(types[file.mimetype])),
  }).array(field, maxFiles);
}
const photoUpload = makeUpload(IMAGE_TYPES, 40);
const mediaUpload = makeUpload({ ...IMAGE_TYPES, ...VIDEO_TYPES }, 12);

// Stores the uploaded files; returns their /uploads/ URLs.
async function storeFiles(list) {
  const urls = [];
  for (const f of list) {
    const name = `${now()}-${newId()}${IMAGE_TYPES[f.mimetype] || VIDEO_TYPES[f.mimetype]}`;
    await files.put(name, f.buffer, f.mimetype);
    urls.push(`/uploads/${name}`);
  }
  return urls;
}

// Every uploaded file a tile's media uses (a gallery holds several).
function removeMedia(media) {
  if (!media) return;
  for (const m of media.type === 'gallery' ? media.items || [] : [media]) removeUpload(m.url);
}

function removeUpload(url) {
  if (typeof url === 'string' && url.startsWith('/uploads/')) {
    Promise.resolve(files.remove(path.basename(url))).catch(() => {});
  }
}

function runUpload(mw, req, res, next) {
  mw(req, res, (err) => {
    if (err) {
      const mb = Math.floor(uploadLimit / 1048576);
      const msg = err.code === 'LIMIT_FILE_SIZE' ? `That file is too large (the limit is ${mb} MB).` : err.message;
      return res.status(400).json({ error: msg });
    }
    // The handlers after an upload are async (they store the files): report a storage failure.
    Promise.resolve(next()).catch((e) => {
      console.error(e);
      if (!res.headersSent) res.status(500).json({ error: e.setup ? e.message : 'Saving the file failed. Try again.' }); // setup: a store the host has to connect
    });
  });
}

// ---------- app ----------

const app = express();
const json = express.json({ limit: '200kb' });
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

function checkPin(req, res, next) {
  if (!adminPin) return res.status(503).json({ error: 'No host PIN is set. Set ADMIN_PIN in the site settings.' });
  const a = Buffer.from(String(req.get('x-admin-pin') || ''));
  const b = Buffer.from(adminPin);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return res.status(401).json({ error: "That is not the host's PIN." });
  next();
}

// Copying a party from another server (tools/push_to_site.js): files one at a time, then the state.
// A file bigger than one request comes in pieces: ?part=<0..parts-1>&parts=<n>&size=<bytes>&chunk=<piece size>,
// in order, every piece but the last exactly chunk bytes.
app.put('/api/admin/import/file/:name', checkPin, (req, res, next) => express.raw({ type: () => true, limit: uploadLimit })(req, res, next), (req, res, next) => {
  const name = path.basename(req.params.name);
  if (!/^[\w.-]+$/.test(name)) return res.status(400).json({ error: 'Bad file name.' });
  const type = req.get('content-type') || 'application/octet-stream';
  const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
  if (req.query.parts === undefined) return Promise.resolve(files.put(name, body, type)).then(() => res.json({ ok: true }), next);
  const [part, parts, size, chunk] = ['part', 'parts', 'size', 'chunk'].map((k) => Number(req.query[k]));
  const ok = [part, parts, size, chunk].every(Number.isInteger) && parts >= 1 && part >= 0 && part < parts && chunk > 0 &&
    Math.ceil(size / chunk) === parts && body.length === (part < parts - 1 ? chunk : size - chunk * (parts - 1));
  if (!ok) return res.status(400).json({ error: 'Bad file piece.' });
  Promise.resolve(files.putPart(name, body, type, { part, parts, size, chunk })).then(() => res.json({ ok: true }), next);
});
app.put('/api/admin/import/state', checkPin, express.json({ limit: '5mb' }), (req, res) => {
  const s = req.body;
  if (!s || s.schema !== SCHEMA || !Array.isArray(s.rounds)) return res.status(400).json({ error: 'That is not party data from this app.' });
  state = s;
  changed();
  res.json({ ok: true });
});

app.use(json);
app.get('/api/version', (req, res) => {
  res.set('Cache-Control', 'no-cache');
  res.json({ version: state.version });
});

app.get('/api/state', (req, res) => res.json(publicState(findPlayer(req.get('x-token')))));

app.post('/api/join', (req, res) => {
  const name = clean(req.body.name, 30);
  if (!name) return res.status(400).json({ error: 'Every detective needs a name.' });
  if (state.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
    return res.status(409).json({ error: 'Another detective already goes by that name. Try a variation.' });
  }
  const player = { id: newId(), token: crypto.randomBytes(16).toString('hex'), name, joinedAt: now() };
  state.players.push(player);
  changed();
  res.json({ token: player.token });
});

app.put('/api/answers/:roundId', (req, res) => {
  const player = findPlayer(req.get('x-token'));
  if (!player) return res.status(401).json({ error: 'Please join the case first.' });
  const r = state.rounds.find((x) => x.id === req.params.roundId);
  if (!r || !r.released) return res.status(404).json({ error: 'That round is still sealed.' });
  if (r.questions.every((q) => questionLocked(r, q))) return res.status(423).json({ error: 'The host has closed this round. Answers are final.' });

  const input = req.body.answers && typeof req.body.answers === 'object' ? req.body.answers : {};
  const mine = (state.answers[player.id] ||= {});
  let any = false;
  for (const q of r.questions) {
    if (!(q.id in input) || questionLocked(r, q)) continue;
    let v = clean(input[q.id], 200);
    if (q.type === 'choice' && v && !q.options.includes(v)) continue;
    if (q.type === 'multi') {
      const picks = new Set(parseList(input[q.id]));
      const list = q.options.filter((o) => picks.has(o)).slice(0, q.max);
      v = list.length ? JSON.stringify(list) : '';
    }
    if (q.type === 'match') {
      const src = state.rounds.flatMap((x) => x.questions).find((x) => x.id === q.source);
      const given = parseMap(input[q.id]);
      const out = {};
      for (const o of src ? src.options : []) {
        const m = clean(given[o], 200);
        if (m) out[o] = m;
      }
      v = Object.keys(out).length ? JSON.stringify(out) : '';
    }
    if (v === (mine[q.id]?.value || '')) continue;
    if (v) mine[q.id] = { value: v, at: now() };
    else delete mine[q.id];
    const rulings = state.overrides[player.id]; // a new answer needs new rulings (motive by motive too)
    if (rulings) for (const k of Object.keys(rulings)) if (k === q.id || k.startsWith(`${q.id}::`)) delete rulings[k];
    if (state.loves?.[player.id]) delete state.loves[player.id][q.id];
    any = true;
  }
  if (any) changed();
  res.json({ ok: true, answers: mine });
});

// ---------- admin (the host) ----------

const admin = express.Router();
admin.use(checkPin);

const getRound = (req, res) => {
  const r = state.rounds.find((x) => x.id === req.params.rid);
  if (!r) res.status(404).json({ error: 'No such round.' });
  return r;
};
const getTile = (r, req, res) => {
  const t = r.tiles.find((x) => x.id === req.params.tid);
  if (!t) res.status(404).json({ error: 'No such exhibit.' });
  return t;
};

admin.get('/state', (req, res) => res.json({ ...adminState(), uploadLimit }));

admin.put('/case', (req, res) => {
  const c = state.caseInfo;
  if (req.body.department !== undefined) c.department = clean(req.body.department, 120);
  if (req.body.caseNo !== undefined) c.caseNo = clean(req.body.caseNo, 120);
  if (req.body.title !== undefined) c.title = clean(req.body.title, 160);
  if (req.body.intro !== undefined) c.intro = clean(req.body.intro, 8000);
  changed();
  res.json({ ok: true });
});

admin.put('/rounds/:rid', (req, res) => {
  const r = getRound(req, res);
  if (!r) return;
  const b = req.body;
  if (b.title !== undefined) r.title = clean(b.title, 160) || r.title;
  if (b.tagline !== undefined) r.tagline = clean(b.tagline, 300);
  if (b.questionsTitle !== undefined) r.questionsTitle = clean(b.questionsTitle, 80);
  if (b.locked !== undefined) {
    const was = r.locked;
    r.locked = !!b.locked;
    if (r.locked && !was && r.released) {
      announce('round', r === state.rounds[state.rounds.length - 1]
        ? `Round ${roman(r.number)} is closed, and so is the case. All answers are final.`
        : `Round ${roman(r.number)} is closed. Its answers are final.`);
    }
  }
  if (b.releaseAt !== undefined) {
    const t = b.releaseAt === null ? null : Number(b.releaseAt);
    r.releaseAt = t && Number.isFinite(t) ? t : null;
  }
  if (b.released !== undefined) {
    if (b.released) releaseRound(r);
    else {
      r.released = false;
      r.releasedAt = null;
      r.endsAt = null;
    }
  }
  // The countdown. timerMins: its length (used at the next release or start). timer: 'start' runs it
  // from now for timerMins, 'stop' takes it away. addMins: more (or, below zero, less) time on the
  // clock, never below zero. leftMins: exactly this much time left from now.
  if (b.timerMins !== undefined) {
    const m = Number(b.timerMins);
    if (!Number.isFinite(m) || m <= 0) return res.status(400).json({ error: 'The timer needs a number of minutes.' });
    r.timerMins = clampMins(m, 0.5, MAX_TIMER_MINS);
  }
  if (b.timer === 'start') r.endsAt = now() + timerMinsOf(r) * 60000;
  if (b.timer === 'stop') r.endsAt = null;
  if (b.addMins !== undefined) {
    const m = Number(b.addMins);
    if (!Number.isFinite(m) || !m) return res.status(400).json({ error: 'How many minutes?' });
    const from = r.endsAt && r.endsAt > now() ? r.endsAt : now();
    r.endsAt = Math.max(now(), from + clampMins(m, -MAX_TIMER_MINS, MAX_TIMER_MINS) * 60000);
  }
  if (b.leftMins !== undefined) {
    const m = Number(b.leftMins);
    if (!Number.isFinite(m) || m < 0) return res.status(400).json({ error: 'How many minutes?' });
    r.endsAt = now() + clampMins(m, 0, MAX_TIMER_MINS) * 60000;
  }
  changed();
  res.json({ ok: true });
});

admin.put('/rounds/:rid/tiles/:tid', (req, res) => {
  const r = getRound(req, res);
  if (!r) return;
  const t = getTile(r, req, res);
  if (!t) return;
  if (req.body.label !== undefined) t.label = clean(req.body.label, 60);
  if (req.body.title !== undefined) t.title = clean(req.body.title, 160);
  if (req.body.text !== undefined) t.text = clean(req.body.text, 6000);
  changed();
  res.json({ ok: true });
});

// Adds an exhibit to a round at position `at` (0 = first; last when left out). No button on the desk:
// for putting an exhibit back without replacing the party (which would sign the guests out).
admin.post('/rounds/:rid/tiles', (req, res) => {
  const r = getRound(req, res);
  if (!r) return;
  const t = { id: newId(), label: clean(req.body.label, 60), title: clean(req.body.title, 160), text: clean(req.body.text, 6000), media: null };
  const at = Number.isInteger(req.body.at) ? Math.max(0, Math.min(req.body.at, r.tiles.length)) : r.tiles.length;
  r.tiles.splice(at, 0, t);
  changed();
  res.json({ ok: true, tile: t });
});

admin.post('/rounds/:rid/tiles/:tid/media', (req, res) => {
  const r = getRound(req, res);
  if (!r) return;
  const t = getTile(r, req, res);
  if (!t) return;
  // One file: an image or a video. Several images: a gallery, shown one after another.
  runUpload(mediaUpload('file'), req, res, async () => {
    const list = req.files || [];
    if (!list.length) return res.status(400).json({ error: 'Choose an image (JPEG, PNG, GIF, WebP) or a video (MP4, WebM, MOV).' });
    if (list.length > 1 && list.some((f) => f.mimetype.startsWith('video/'))) {
      return res.status(400).json({ error: 'Several files make a gallery of images; upload a video on its own.' });
    }
    const urls = await storeFiles(list);
    const one = (f, i) => ({ type: f.mimetype.startsWith('video/') ? 'video' : 'image', url: urls[i] });
    const added = list.map(one);
    // ?append=1 adds images to the exhibit's gallery (uploads go one file per request).
    const had = t.media ? (t.media.type === 'gallery' ? t.media.items : [t.media]) : [];
    if (req.query.append && had.length && added.every((m) => m.type === 'image') && had.every((m) => m.type === 'image')) {
      t.media = { type: 'gallery', items: [...had, ...added] };
    } else {
      removeMedia(t.media);
      t.media = added.length > 1 ? { type: 'gallery', items: added } : added[0];
    }
    changed();
    res.json({ ok: true, media: t.media });
  });
});

admin.delete('/rounds/:rid/tiles/:tid/media', (req, res) => {
  const r = getRound(req, res);
  if (!r) return;
  const t = getTile(r, req, res);
  if (!t) return;
  removeMedia(t.media);
  t.media = null;
  changed();
  res.json({ ok: true });
});

function questionFromBody(b, existingId) {
  const lines = (v) => (Array.isArray(v) ? v : String(v ?? '').split('\n'));
  return makeQuestion({
    id: existingId,
    prompt: b.prompt,
    options: b.type === 'choice' || b.type === 'multi' ? lines(b.options) : [],
    answers: lines(b.answers),
    points: b.points,
    main: b.main,
    type: b.type,
    max: b.max,
    source: b.source,
    anyAnswer: b.anyAnswer,
    extra: b.extra,
    penalty: b.penalty,
    judge: b.judge,
  });
}

admin.post('/rounds/:rid/questions', (req, res) => {
  const r = getRound(req, res);
  if (!r) return;
  const q = questionFromBody(req.body);
  if (!q.prompt) return res.status(400).json({ error: 'A question needs wording.' });
  if ((req.body.type === 'choice' || req.body.type === 'multi') && q.options.length < 2) return res.status(400).json({ error: 'This question needs at least two choices.' });
  if (req.body.type === 'match' && !q.source) return res.status(400).json({ error: 'Choose the "pick suspects" question this one follows.' });
  r.questions.push(q);
  changed();
  res.json({ ok: true });
});

admin.put('/rounds/:rid/questions/:qid', (req, res) => {
  const r = getRound(req, res);
  if (!r) return;
  const i = r.questions.findIndex((x) => x.id === req.params.qid);
  if (i < 0) return res.status(404).json({ error: 'No such question.' });
  const q = questionFromBody(req.body, r.questions[i].id);
  if (!q.prompt) return res.status(400).json({ error: 'A question needs wording.' });
  if ((req.body.type === 'choice' || req.body.type === 'multi') && q.options.length < 2) return res.status(400).json({ error: 'This question needs at least two choices.' });
  if (req.body.type === 'match' && !q.source) return res.status(400).json({ error: 'Choose the "pick suspects" question this one follows.' });
  r.questions[i] = q;
  changed();
  res.json({ ok: true });
});

admin.delete('/rounds/:rid/questions/:qid', (req, res) => {
  const r = getRound(req, res);
  if (!r) return;
  r.questions = r.questions.filter((x) => x.id !== req.params.qid);
  changed();
  res.json({ ok: true });
});

// The host's ruling on an answer: value true (right), false (wrong) or null (back to the automatic
// check). With who: the ruling on that suspect's motive only (match questions judged by rules).
admin.post('/overrides', (req, res) => {
  const { playerId, questionId, value, who } = req.body;
  if (!state.players.some((p) => p.id === playerId)) return res.status(404).json({ error: 'No such guest.' });
  const o = (state.overrides[playerId] ||= {});
  const k = who ? motiveOverrideKey(questionId, who) : questionId;
  if (value === true || value === false) o[k] = value;
  else delete o[k];
  changed();
  res.json({ ok: true });
});

// The leaderboard guests see is a copy of the standings taken when the host releases (or updates) it.
admin.post('/leaderboard', (req, res) => {
  const action = req.body.action;
  if (action === 'release' || action === 'update') {
    const first = !state.board;
    snapshotBoard();
    if (first) announce('host', 'The leaderboard is out! See where you stand on the Leaderboard tab.');
  } else if (action === 'hide') {
    state.board = null;
  } else {
    return res.status(400).json({ error: 'Release, update or hide?' });
  }
  changed();
  res.json({ ok: true });
});

// The host loves an answer: the question's extra points on top (value false takes them back).
admin.post('/loves', (req, res) => {
  const { playerId, questionId, value } = req.body;
  if (!state.players.some((p) => p.id === playerId)) return res.status(404).json({ error: 'No such guest.' });
  const l = ((state.loves ||= {})[playerId] ||= {});
  if (value === true) l[questionId] = true;
  else delete l[questionId];
  changed();
  res.json({ ok: true });
});

admin.post('/announce', (req, res) => {
  const text = clean(req.body.text, 300);
  if (!text) return res.status(400).json({ error: 'The wire service needs a message.' });
  announce('host', text);
  changed();
  res.json({ ok: true });
});

// The host can reword or remove what is on the wire, or clear it. Guests' phones only pop up new
// messages, so an edit or a removal does not ring again.
admin.put('/announcements/:id', (req, res) => {
  const a = state.announcements.find((x) => x.id === req.params.id);
  if (!a) return res.status(404).json({ error: 'That message is no longer on the wire.' });
  const text = clean(req.body.text, 300);
  if (!text) return res.status(400).json({ error: 'The wire service needs a message.' });
  a.text = text;
  changed();
  res.json({ ok: true });
});

admin.delete('/announcements/:id', (req, res) => {
  state.announcements = state.announcements.filter((x) => x.id !== req.params.id);
  changed();
  res.json({ ok: true });
});

admin.delete('/announcements', (req, res) => {
  state.announcements = [];
  changed();
  res.json({ ok: true });
});

admin.delete('/players/:id', (req, res) => {
  state.players = state.players.filter((x) => x.id !== req.params.id);
  delete state.answers[req.params.id];
  delete state.overrides[req.params.id];
  if (state.loves) delete state.loves[req.params.id];
  changed();
  res.json({ ok: true });
});

// Photos tab ("The Usual Suspects"): only the host adds photos.
admin.post('/photos', (req, res) => {
  runUpload(photoUpload('photo'), req, res, async () => {
    const list = req.files || [];
    if (!list.length) return res.status(400).json({ error: 'Please choose JPEG, PNG, GIF or WebP photos.' });
    const caption = clean(req.body.caption, 140);
    for (const url of await storeFiles(list)) state.photos.push({ id: newId(), url, caption, by: 'Host', at: now() });
    changed();
    res.json({ ok: true, added: list.length });
  });
});

admin.put('/photos/:id', (req, res) => {
  const photo = state.photos.find((x) => x.id === req.params.id);
  if (!photo) return res.status(404).json({ error: 'No such photo.' });
  photo.caption = clean(req.body.caption, 140);
  changed();
  res.json({ ok: true });
});

admin.delete('/photos/:id', (req, res) => {
  const photo = state.photos.find((x) => x.id === req.params.id);
  if (!photo) return res.status(404).json({ error: 'No such photo.' });
  state.photos = state.photos.filter((x) => x !== photo);
  removeUpload(photo.url);
  changed();
  res.json({ ok: true });
});

app.use('/api/admin', admin);

// Async route errors (storage failures) come back as JSON.
app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || 500).json({ error: err.type === 'entity.too.large' ? 'That is too large.' : err.setup ? err.message : 'Something went wrong. Try again.' });
});

module.exports = { configure, app, seedState, upgradeState, getState, setState, isDirty, clearDirty, applySchedule, nextReleaseAt, ruleMatches };
