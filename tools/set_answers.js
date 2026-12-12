// Puts the host's private answer key on a party: the local one or a deployed site. The key lives in
// data/answer-key.json (data/ is never committed: the repository is public, and guests must never see
// an answer). It only changes the questions' accepted answers and scoring settings; guests, their
// answers and everything else stay as they are. Run it again after any change to the key.
//
// Key file: { "questions": [ { "round": 1, "prompt": "<start of the question's wording>",
//   "answers": [...], "judge": "rules", "anyAnswer": false, "points": 5 }, ... ] }
//   Any field left out keeps the question's current value. For written answers judged by rules,
//   see "written answers judged by rules" in core.js.
//
// Usage (PowerShell):  $env:ADMIN_PIN = '<the party's host PIN>'; node tools/set_answers.js http://localhost:3000
//        (bash):       ADMIN_PIN=<pin> node tools/set_answers.js https://your-site.netlify.app [path/to/key.json]

const fs = require('fs');
const path = require('path');

const site = (process.argv.find((a) => /^https?:\/\//.test(a)) || '').replace(/\/+$/, '');
const keyFile = process.argv.find((a) => a.endsWith('.json')) || path.join(__dirname, '..', 'data', 'answer-key.json');
const pin = process.env.ADMIN_PIN;

if (!site || !pin) {
  console.error('Usage: ADMIN_PIN=<pin> node tools/set_answers.js https://your-site.example [key.json]');
  process.exit(1);
}

async function call(url, opts = {}) {
  const r = await fetch(site + url, { ...opts, headers: { 'x-admin-pin': pin, 'content-type': 'application/json', ...opts.headers } });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${url}: ${r.status} ${body.error || ''}`);
  return body;
}

(async () => {
  const key = JSON.parse(fs.readFileSync(keyFile, 'utf8'));
  const state = await call('/api/admin/state');
  let changed = 0;
  for (const k of key.questions) {
    const r = state.rounds.find((x) => x.number === k.round);
    const q = r && r.questions.find((x) => x.prompt.toLowerCase().startsWith(k.prompt.toLowerCase()));
    if (!q) throw new Error(`Round ${k.round}: no question starting "${k.prompt}"`);
    const body = { ...q };
    for (const f of ['answers', 'judge', 'anyAnswer', 'points', 'penalty', 'extra']) if (k[f] !== undefined) body[f] = k[f];
    await call(`/api/admin/rounds/${r.id}/questions/${q.id}`, { method: 'PUT', body: JSON.stringify(body) });
    // Counts only: the answers themselves are never printed.
    console.log(`Round ${k.round} · ${q.prompt.slice(0, 50)}: ${body.answers.length} accepted answer${body.answers.length === 1 ? '' : 's'}, ${body.points} pts${body.judge ? `, judged by ${body.judge}` : ''}`);
    changed++;
  }
  console.log(`Done: ${changed} questions set on ${site}.`);
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
