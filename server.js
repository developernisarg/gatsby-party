// Gatsby Party: puzzles, host-released clues and a live photo gallery.
// Run with `npm start`, then open the printed address on every phone on the same Wi-Fi.

const express = require('express');
const multer = require('multer');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.join(__dirname, 'data');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const STATE_FILE = path.join(DATA_DIR, 'state.json');
const CONFIG_FILE = path.join(DATA_DIR, 'config.json');

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// ---------- persistence ----------

const newId = () => crypto.randomBytes(6).toString('hex');
const now = () => Date.now();

function loadConfig() {
  let cfg = {};
  if (fs.existsSync(CONFIG_FILE)) cfg = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
  if (process.env.HOST_PIN) cfg.hostPin = String(process.env.HOST_PIN);
  if (!cfg.hostPin) cfg.hostPin = String(crypto.randomInt(100000, 1000000));
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(cfg, null, 2));
  return cfg;
}

function seedState() {
  const seed = require('./seed');
  return {
    title: seed.title,
    intro: seed.intro,
    puzzles: seed.puzzles.map((p) => ({ id: newId(), solvedBy: [], ...p })),
    clues: seed.clues.map((c) => ({ id: newId(), releasedAt: c.released ? now() : null, ...c })),
    players: [],
    photos: [],
    announcements: [],
    version: 1,
  };
}

const config = loadConfig();
let state = fs.existsSync(STATE_FILE)
  ? JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'))
  : seedState();

let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const tmp = STATE_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
    fs.renameSync(tmp, STATE_FILE);
  }, 200);
}
save();

// ---------- live updates (server-sent events) ----------

const listeners = new Set();
function changed() {
  state.version += 1;
  save();
  const msg = `data: ${state.version}\n\n`;
  for (const res of listeners) res.write(msg);
}
setInterval(() => {
  for (const res of listeners) res.write(': ping\n\n');
}, 25000);

// ---------- helpers ----------

const normalize = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const clean = (s, max) => String(s || '').trim().slice(0, max);

function findPlayer(token) {
  return token ? state.players.find((p) => p.token === token) : null;
}

function leaderboard() {
  return state.players
    .map((p) => ({ id: p.id, name: p.name, score: p.score, solved: p.solved.length, lastSolveAt: p.lastSolveAt }))
    .sort((a, b) => b.score - a.score || (a.lastSolveAt || 0) - (b.lastSolveAt || 0));
}

function publicState(player) {
  return {
    title: state.title,
    intro: state.intro,
    version: state.version,
    me: player ? { id: player.id, name: player.name, score: player.score } : null,
    puzzles: state.puzzles
      .filter((p) => p.released)
      .map((p) => ({
        id: p.id,
        title: p.title,
        prompt: p.prompt,
        points: p.points,
        solvedCount: p.solvedBy.length,
        firstSolver: p.solvedBy[0] ? nameOf(p.solvedBy[0]) : null,
        solved: player ? player.solved.includes(p.id) : false,
      })),
    clues: state.clues
      .filter((c) => c.released)
      .sort((a, b) => a.releasedAt - b.releasedAt)
      .map((c) => ({ id: c.id, text: c.text, releasedAt: c.releasedAt })),
    photos: state.photos.slice().reverse(),
    announcements: state.announcements.slice(-20).reverse(),
    leaderboard: leaderboard(),
  };
}

function nameOf(playerId) {
  const p = state.players.find((x) => x.id === playerId);
  return p ? p.name : 'A departed guest';
}

// ---------- app ----------

const app = express();
app.use(express.json({ limit: '100kb' }));
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '7d' }));

app.get('/api/events', (req, res) => {
  res.set({
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
  });
  res.flushHeaders();
  res.write(`data: ${state.version}\n\n`);
  listeners.add(res);
  req.on('close', () => listeners.delete(res));
});

app.get('/api/state', (req, res) => {
  res.json(publicState(findPlayer(req.get('x-token'))));
});

app.post('/api/join', (req, res) => {
  const name = clean(req.body.name, 30);
  if (!name) return res.status(400).json({ error: 'Every guest needs a name, old sport.' });
  if (state.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
    return res.status(409).json({ error: 'That name is already on the guest list. Try another.' });
  }
  const player = { id: newId(), token: crypto.randomBytes(16).toString('hex'), name, score: 0, solved: [], joinedAt: now(), lastSolveAt: null };
  state.players.push(player);
  changed();
  res.json({ token: player.token });
});

const lastGuess = new Map();
app.post('/api/puzzles/:id/guess', (req, res) => {
  const player = findPlayer(req.get('x-token'));
  if (!player) return res.status(401).json({ error: 'Please join the party first.' });
  const puzzle = state.puzzles.find((p) => p.id === req.params.id && p.released);
  if (!puzzle) return res.status(404).json({ error: 'No such puzzle.' });
  if (player.solved.includes(puzzle.id)) return res.json({ correct: true, already: true });

  const t = lastGuess.get(player.id) || 0;
  if (now() - t < 1500) return res.status(429).json({ error: 'Easy there. One guess at a time.' });
  lastGuess.set(player.id, now());

  const guess = normalize(req.body.answer);
  const correct = guess && puzzle.answers.some((a) => normalize(a) === guess);
  if (!correct) return res.json({ correct: false });

  const first = puzzle.solvedBy.length === 0;
  const bonus = first ? Math.ceil(puzzle.points / 2) : 0;
  puzzle.solvedBy.push(player.id);
  player.solved.push(puzzle.id);
  player.score += puzzle.points + bonus;
  player.lastSolveAt = now();
  state.announcements.push({
    id: newId(),
    at: now(),
    kind: 'solve',
    text: first
      ? `${player.name} was first to crack "${puzzle.title}" (+${puzzle.points + bonus})`
      : `${player.name} solved "${puzzle.title}"`,
  });
  changed();
  res.json({ correct: true, points: puzzle.points + bonus, first });
});

const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (req, file, cb) => {
      const ext = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/gif': '.gif', 'image/webp': '.webp' }[file.mimetype];
      cb(null, `${Date.now()}-${newId()}${ext}`);
    },
  }),
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    cb(null, ['image/jpeg', 'image/png', 'image/gif', 'image/webp'].includes(file.mimetype));
  },
});

app.post('/api/photos', (req, res) => {
  const player = findPlayer(req.get('x-token'));
  if (!player) return res.status(401).json({ error: 'Please join the party first.' });
  upload.single('photo')(req, res, (err) => {
    if (err) return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'Photo too large (20 MB max).' : err.message });
    if (!req.file) return res.status(400).json({ error: 'Please choose a JPEG, PNG, GIF or WebP photo.' });
    const photo = { id: newId(), url: `/uploads/${req.file.filename}`, caption: clean(req.body.caption, 140), by: player.name, byId: player.id, at: now() };
    state.photos.push(photo);
    changed();
    res.json(photo);
  });
});

// ---------- host ----------

const host = express.Router();
host.use((req, res, next) => {
  const pin = String(req.get('x-host-pin') || '');
  const a = Buffer.from(pin);
  const b = Buffer.from(config.hostPin);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return res.status(401).json({ error: 'Wrong host PIN.' });
  next();
});

host.get('/state', (req, res) => {
  res.json({
    ...state,
    players: state.players.map(({ token, ...p }) => p),
    leaderboard: leaderboard(),
  });
});

host.put('/party', (req, res) => {
  if (req.body.title !== undefined) state.title = clean(req.body.title, 120);
  if (req.body.intro !== undefined) state.intro = clean(req.body.intro, 2000);
  changed();
  res.json({ ok: true });
});

function puzzleFields(body) {
  const answers = (Array.isArray(body.answers) ? body.answers : String(body.answers || '').split('\n'))
    .map((a) => clean(a, 200))
    .filter(Boolean);
  return {
    title: clean(body.title, 120),
    prompt: clean(body.prompt, 4000),
    answers,
    points: Math.max(0, Math.min(1000, parseInt(body.points, 10) || 10)),
  };
}

host.post('/puzzles', (req, res) => {
  const f = puzzleFields(req.body);
  if (!f.title || !f.answers.length) return res.status(400).json({ error: 'A puzzle needs a title and at least one answer.' });
  state.puzzles.push({ id: newId(), ...f, released: !!req.body.released, solvedBy: [] });
  if (req.body.released) state.announcements.push({ id: newId(), at: now(), kind: 'puzzle', text: `New puzzle: "${f.title}"` });
  changed();
  res.json({ ok: true });
});

host.put('/puzzles/:id', (req, res) => {
  const p = state.puzzles.find((x) => x.id === req.params.id);
  if (!p) return res.status(404).json({ error: 'No such puzzle.' });
  const wasReleased = p.released;
  if (req.body.released !== undefined && Object.keys(req.body).length === 1) {
    p.released = !!req.body.released;
  } else {
    const f = puzzleFields(req.body);
    if (!f.title || !f.answers.length) return res.status(400).json({ error: 'A puzzle needs a title and at least one answer.' });
    Object.assign(p, f);
    if (req.body.released !== undefined) p.released = !!req.body.released;
  }
  if (p.released && !wasReleased) {
    state.announcements.push({ id: newId(), at: now(), kind: 'puzzle', text: `New puzzle: "${p.title}"` });
  }
  changed();
  res.json({ ok: true });
});

host.delete('/puzzles/:id', (req, res) => {
  const p = state.puzzles.find((x) => x.id === req.params.id);
  if (!p) return res.status(404).json({ error: 'No such puzzle.' });
  state.puzzles = state.puzzles.filter((x) => x !== p);
  // Points stay with players who already solved it; only the puzzle disappears.
  changed();
  res.json({ ok: true });
});

host.post('/clues', (req, res) => {
  const text = clean(req.body.text, 2000);
  if (!text) return res.status(400).json({ error: 'A clue needs text.' });
  const released = !!req.body.released;
  state.clues.push({ id: newId(), text, released, releasedAt: released ? now() : null });
  if (released) state.announcements.push({ id: newId(), at: now(), kind: 'clue', text: 'A new clue has been released!' });
  changed();
  res.json({ ok: true });
});

host.put('/clues/:id', (req, res) => {
  const c = state.clues.find((x) => x.id === req.params.id);
  if (!c) return res.status(404).json({ error: 'No such clue.' });
  if (req.body.text !== undefined) {
    const text = clean(req.body.text, 2000);
    if (!text) return res.status(400).json({ error: 'A clue needs text.' });
    c.text = text;
  }
  if (req.body.released !== undefined) {
    const was = c.released;
    c.released = !!req.body.released;
    if (c.released && !was) {
      c.releasedAt = now();
      state.announcements.push({ id: newId(), at: now(), kind: 'clue', text: 'A new clue has been released!' });
    }
  }
  changed();
  res.json({ ok: true });
});

host.delete('/clues/:id', (req, res) => {
  state.clues = state.clues.filter((x) => x.id !== req.params.id);
  changed();
  res.json({ ok: true });
});

host.post('/announce', (req, res) => {
  const text = clean(req.body.text, 300);
  if (!text) return res.status(400).json({ error: 'Say something, old sport.' });
  state.announcements.push({ id: newId(), at: now(), kind: 'host', text });
  changed();
  res.json({ ok: true });
});

host.post('/players/:id/points', (req, res) => {
  const p = state.players.find((x) => x.id === req.params.id);
  if (!p) return res.status(404).json({ error: 'No such guest.' });
  p.score += parseInt(req.body.delta, 10) || 0;
  changed();
  res.json({ ok: true });
});

host.delete('/players/:id', (req, res) => {
  state.players = state.players.filter((x) => x.id !== req.params.id);
  changed();
  res.json({ ok: true });
});

host.delete('/photos/:id', (req, res) => {
  const photo = state.photos.find((x) => x.id === req.params.id);
  if (!photo) return res.status(404).json({ error: 'No such photo.' });
  state.photos = state.photos.filter((x) => x !== photo);
  fs.rm(path.join(UPLOAD_DIR, path.basename(photo.url)), { force: true }, () => {});
  changed();
  res.json({ ok: true });
});

app.use('/api/host', host);

app.listen(PORT, '0.0.0.0', () => {
  const addrs = Object.values(os.networkInterfaces())
    .flat()
    .filter((i) => i && i.family === 'IPv4' && !i.internal)
    .map((i) => i.address);
  console.log('\n  âœ¦ The Gatsby Party is open âœ¦\n');
  console.log(`  On this computer:  http://localhost:${PORT}`);
  for (const a of addrs) console.log(`  Guests (same Wi-Fi): http://${a}:${PORT}`);
  console.log(`\n  Host page: /host.html    Host PIN: ${config.hostPin}`);
  console.log('  (set HOST_PIN to choose your own; it is kept in data/config.json)\n');
});
