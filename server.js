// The Case of the Missing Envelope: A Gatsby Scandal. A 1920s mystery party app.
// Rounds of evidence released by the host (admin), one shared statement (answers) page,
// a live leaderboard and a photo wall of the usual suspects (uploaded by the host).
//
// This file runs it as a Node server with everything on disk (`npm start`). On Netlify the same
// game (core.js) runs in netlify/functions/api.mjs with Netlify Blobs for storage.

const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const core = require('./core');

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(__dirname, 'data');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const STATE_FILE = path.join(DATA_DIR, 'state.json');
const CONFIG_FILE = path.join(DATA_DIR, 'config.json');

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

function loadConfig() {
  let cfg = {};
  if (fs.existsSync(CONFIG_FILE)) cfg = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
  if (cfg.hostPin && !cfg.adminPin) cfg.adminPin = cfg.hostPin;
  delete cfg.hostPin;
  const envPin = process.env.ADMIN_PIN || process.env.HOST_PIN;
  if (envPin) cfg.adminPin = String(envPin);
  if (!cfg.adminPin) cfg.adminPin = String(crypto.randomInt(100000, 1000000));
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(cfg, null, 2));
  return cfg;
}

const config = loadConfig();

core.configure({
  adminPin: config.adminPin,
  files: {
    put: (name, buffer) => fs.promises.writeFile(path.join(UPLOAD_DIR, name), buffer),
    // Pieces arrive in order: the first one starts the file, the rest are added to its end.
    putPart: (name, buffer, type, { part }) => (part === 0 ? fs.promises.writeFile : fs.promises.appendFile)(path.join(UPLOAD_DIR, name), buffer),
    remove: (name) => fs.promises.rm(path.join(UPLOAD_DIR, name), { force: true }),
    seedFrom: (src, name) => {
      if (!fs.existsSync(src)) return false;
      fs.copyFileSync(src, path.join(UPLOAD_DIR, name));
      return true;
    },
  },
});

function loadState() {
  if (!fs.existsSync(STATE_FILE)) return core.seedState();
  const s = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
  if (s.schema !== 2) {
    const backup = path.join(DATA_DIR, `state-v1-backup-${Date.now()}.json`);
    fs.copyFileSync(STATE_FILE, backup);
    console.log(`  Older party data saved as data/${path.basename(backup)}; starting the new case fresh.`);
  }
  return core.upgradeState(s);
}
core.setState(loadState());

// Write at most every 250 ms after a change.
let saveTimer = null;
function writeNow() {
  clearTimeout(saveTimer);
  saveTimer = null;
  core.clearDirty();
  const tmp = STATE_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(core.getState(), null, 2));
  fs.renameSync(tmp, STATE_FILE);
}
function saveSoon() {
  if (core.isDirty() && !saveTimer) saveTimer = setTimeout(writeNow, 250);
}
for (const sig of ['SIGINT', 'SIGTERM', 'SIGBREAK', 'SIGHUP']) {
  process.on(sig, () => {
    writeNow();
    process.exit(0);
  });
}
writeNow();

const app = express();
app.get('/host.html', (req, res) => res.redirect('/admin.html'));
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '7d' }));
// Any request may change the state: save once it has been handled.
app.use((req, res, next) => {
  res.on('finish', saveSoon);
  next();
});
app.use(core.app);

// Scheduled releases.
setInterval(() => {
  core.applySchedule();
  saveSoon();
}, 1000);

app.listen(PORT, '0.0.0.0', () => {
  const addrs = Object.values(os.networkInterfaces())
    .flat()
    .filter((i) => i && i.family === 'IPv4' && !i.internal)
    .map((i) => i.address);
  console.log('\n  ** The Case of the Missing Envelope: A Gatsby Scandal is open **\n');
  console.log(`  On this computer:     http://localhost:${PORT}`);
  for (const a of addrs) console.log(`  Guests (same Wi-Fi):  http://${a}:${PORT}`);
  console.log(`\n  Host's desk: /admin.html    PIN: ${config.adminPin}`);
  console.log('  (set ADMIN_PIN to choose your own; it is kept in data/config.json)\n');
});
