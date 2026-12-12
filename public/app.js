// Guest page: a small hash-routed app.
//   #/            case file + rounds        #/round/N       the exhibits of round N
//   #/statement   answers for every round
//   #/photos      photo wall
//   #/leaderboard the standings, once the host releases them

const store = {
  get: (k, d = null) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};

let token = store.get('gp-token');
// Every detective who played on this phone, so a signed-out guest can come back: [{ token, name }].
let saved = store.get('gp-saved', []);
const saveDetective = (t, name) => {
  saved = [{ token: t, name }, ...saved.filter((d) => d.token !== t)].slice(0, 8);
  store.set('gp-saved', saved);
};
// The newest wire message each detective has seen (the bell's dot counts the ones after it).
const wireRead = store.get('gp-wire-read', {});
const readAt = () => (token && wireRead[token]) || 0;
let freshIds = new Set(); // messages that were new when the bell was tapped: marked until the guest moves on
let goWire = false; // scroll to the wire once the case file is on screen
const forgetDetective = (t) => {
  saved = saved.filter((d) => d.token !== t);
  store.set('gp-saved', saved);
};
let S = null; // latest state from the server
let clockOffset = 0;
let mountedKey = null;
let lastAnnouncementAt = Number(store.get('gp-last-ann-at', 0)) || 0; // newest message already shown
let firstLoad = true;
const seenTiles = new Set(store.get('gp-seen-tiles', []));

const auth = () => (token ? { 'x-token': token } : {});
const serverNow = () => Date.now() + clockOffset;

function parseRoute() {
  const [name, arg] = location.hash.replace(/^#\/?/, '').split('/');
  return { name: name || 'home', arg: arg ? Number(arg) : null };
}

let requestSeq = 0;
let appliedSeq = 0;

async function refresh() {
  const seq = ++requestSeq;
  const usedToken = token;
  let next;
  try {
    next = await api('/api/state', { headers: auth() });
  } catch {
    return;
  }
  // Responses can arrive out of order (a live update racing a sign-up); keep only the newest,
  // and ignore any answer to a request made with a different token.
  if (seq < appliedSeq || usedToken !== token) return;
  appliedSeq = seq;
  S = next;
  clockOffset = S.serverNow - Date.now();
  if (token && !S.me) {
    forgetDetective(token); // the host removed this guest, or the party was reset
    token = null;
    store.set('gp-token', null);
  }
  if (S.me && !saved.some((d) => d.token === token && d.name === S.me.name)) saveDetective(token, S.me.name);
  render();
  announce();
  firstLoad = false;
}

function render() {
  if (!S) return;
  let route = parseRoute();
  if ((!S.me && route.name !== 'home') || (route.name === 'leaderboard' && !S.leaderboard)) {
    location.hash = '#/';
    route = { name: 'home', arg: null };
  }
  const view = views[route.name] || views.home;
  const key = `${route.name}/${route.arg}/${!!S.me}`;
  if (key !== mountedKey) {
    mountedKey = key;
    $('view').innerHTML = view.mount(route);
    view.update(route, true);
    window.scrollTo({ top: 0 });
  } else {
    view.update(route, false);
  }

  $('tabs').classList.toggle('hidden', !S.me);
  document.body.classList.toggle('signed-in', !!S.me);
  $('tab-board').classList.toggle('hidden', !S.leaderboard);
  updateBell();
  updateClock();
  if (goWire && route.name === 'home' && S.me) {
    goWire = false;
    requestAnimationFrame(showWire);
  }
  const tab = route.name === 'round' ? 'home' : route.name;
  document.querySelectorAll('#tabs .tab-row a').forEach((a) => a.classList.toggle('active', a.dataset.tab === tab));
  // A shortcut to each round, above the menu, as soon as the host opens it.
  const open = S.me ? S.rounds.filter((r) => r.released) : [];
  const jump = open.map((r) => `<a href="#/round/${r.number}" class="${route.name === 'round' && route.arg === r.number ? 'active' : ''}">Round ${roman(r.number)}</a>`).join('');
  if ($('round-jump').innerHTML !== jump) $('round-jump').innerHTML = jump;
  document.body.classList.toggle('has-jump', open.length > 0);
  tick();
}

window.addEventListener('hashchange', () => {
  if (parseRoute().name !== 'home') freshIds = new Set();
  render();
});

// ---------------------------------------------------------------- the round's countdown (top left)
// The newest open round's clock, set by the host. At zero it says "Time's up" and nothing else changes.
function updateClock() {
  const open = S && S.me ? S.rounds.filter((r) => r.released) : [];
  const r = open[open.length - 1];
  const on = !!(r && r.endsAt);
  $('clock').classList.toggle('hidden', !on);
  document.body.classList.toggle('has-clock', on);
  if (!on) return;
  const left = r.endsAt - serverNow();
  $('clock').href = `#/round/${r.number}`;
  $('clock-k').textContent = `Round ${roman(r.number)}`;
  $('clock-t').textContent = left > 0 ? clockText(left) : "Time's up";
  $('clock').classList.toggle('low', left > 0 && left <= 60000);
  $('clock').classList.toggle('up', left <= 0);
  $('clock').setAttribute('aria-label', left > 0 ? `Round ${roman(r.number)}: ${clockText(left)} left` : `Round ${roman(r.number)}: time's up`);
}

// ---------------------------------------------------------------- the bell (top right)
// A dot counts the wire messages this detective has not seen; tapping it goes down to the wire on the
// case file, marks the new ones there, and clears the dot.
function updateBell() {
  const n = S.me ? S.announcements.filter((a) => a.at > readAt()).length : 0;
  $('bell').classList.toggle('hidden', !S.me);
  $('bell-dot').hidden = !n;
  $('bell-dot').textContent = n > 9 ? '9+' : String(n);
  $('bell').setAttribute('aria-label', n ? `Announcements, ${n} new` : 'Announcements');
}

function markWireRead() {
  const newest = S.announcements[0];
  if (!token || !newest) return;
  wireRead[token] = Math.max(readAt(), newest.at);
  store.set('gp-wire-read', wireRead);
}

function showWire() {
  const card = $('wire');
  if (!card) return;
  views.home.update(); // shows the messages just marked new
  card.scrollIntoView({ behavior: 'smooth', block: 'center' });
  card.classList.remove('flash');
  void card.offsetWidth; // restart the glow
  card.classList.add('flash');
}

$('bell').addEventListener('click', () => {
  if (!S || !S.me) return;
  freshIds = new Set(S.announcements.filter((a) => a.at > readAt()).map((a) => a.id));
  markWireRead();
  updateBell();
  if (parseRoute().name === 'home') return showWire();
  goWire = true;
  location.hash = '#/';
});

// ---------------------------------------------------------------- views

const views = {};

views.home = {
  mount: () => `
    <header class="masthead">
      <div class="fan"></div>
      <div class="kicker" id="h-dept"></div>
      <h1 id="h-title"></h1>
      <div class="caseno" id="h-caseno"></div>
      <div class="rule">✦</div>
    </header>
    ${S.me ? `<div class="card welcome">
           <div class="kicker">Detective on the case</div>
           <h2>Hello, Detective <span class="deco">${esc(S.me.name)}</span>!</h2>
           <p>You are a detective on this case. Study the exhibits in each round, then answer the two big questions on the <a href="#/statement">Answers</a> tab: <b>who has the envelope?</b> and <b>what was their motive?</b> Bonus questions earn extra points. The highest score wins the Grand Prize.</p>
           <div class="sign-out">Not ${esc(S.me.name)}? <button type="button" class="small ghost" id="sign-out">Sign out</button></div>
         </div>` : ''}
    <article class="paper"><div class="stamp">OPEN</div><div id="h-intro"></div></article>
    ${S.me
      ? `<h2 class="center">The Clues</h2>
         <div class="rounds" id="h-rounds"></div>
         <div class="cta stack" id="h-links"></div>
         <div class="card" id="wire"><h3>From the Wire</h3><ul class="feed" id="h-feed"></ul></div>`
      : `<form class="card" id="join-form">
           <h2>Join the Case, Detective</h2>
           <p class="muted">Every guest is a detective tonight. Give your name (aliases are allowed, provided they are amusing) and you're on the case.</p>
           <label for="join-name">Your name</label>
           <div class="row">
             <input id="join-name" class="grow" maxlength="30" autocomplete="nickname" placeholder="e.g. Daisy Fay" required>
             <button type="submit">Join the Case</button>
           </div>
           <div class="feedback bad" id="join-error"></div>
           ${saved.length ? `
             <div class="saved-detectives">
               <div class="kicker">Played on this phone before?</div>
               ${saved.map((d) => `
                 <div class="row">
                   <button type="button" class="grow ghost" data-resume="${esc(d.token)}">Continue as ${esc(d.name)}</button>
                   <button type="button" class="small ghost" data-forget="${esc(d.token)}" aria-label="Forget ${esc(d.name)} on this phone">✕</button>
                 </div>`).join('')}
             </div>` : ''}
         </form>`}`,

  update() {
    const c = S.caseInfo;
    $('h-dept').textContent = c.department;
    $('h-title').textContent = c.title;
    $('h-caseno').textContent = c.caseNo;
    $('h-intro').innerHTML = richText(c.intro);
    document.title = c.title;
    if (!S.me) return;

    $('h-rounds').innerHTML = S.rounds.map(roundCard).join('');

    const anyOpen = S.rounds.some((r) => r.released);
    $('h-links').innerHTML = anyOpen ? '<a class="btn wide" href="#/statement">Submit Your Answers</a>' : '';

    const unread = S.announcements.filter((a) => a.at > readAt()).length;
    $('h-feed').innerHTML = S.announcements.length
      ? S.announcements.slice(0, Math.max(6, unread, freshIds.size)).map((a) => `
          <li class="${freshIds.has(a.id) ? 'new' : ''}"><time>${timeOf(a.at)}</time>${esc(a.text)}${freshIds.has(a.id) ? ' <span class="new-tag">New</span>' : ''}</li>`).join('')
      : '<li class="empty">Quiet, for now. Suspiciously so.</li>';
  },
};

function roundCard(r) {
  const head = `
    <div class="num"><span>${roman(r.number)}</span></div>
    <div>
      <h3>${esc(r.title)}</h3>
      ${r.tagline ? `<div class="tag">${esc(r.tagline)}</div>` : ''}
      ${r.released
        ? `<div class="status ${r.locked ? 'closed' : 'open'}">${r.locked ? 'Closed' : `Open · ${r.tiles.length} exhibits`}</div>`
        : `<div class="status muted">${r.releaseAt
            ? `Unsealed at ${timeOf(r.releaseAt)} · in <span data-until="${r.releaseAt}"></span>`
            : 'Sealed until the host opens it'}</div>`}
    </div>`;
  return r.released
    ? `<a class="round-card" href="#/round/${r.number}">${head}<span class="arrow">›</span></a>`
    : `<div class="round-card sealed">${head}<span class="arrow">🔒</span></div>`;
}

views.round = {
  mount: (route) => `
    <div class="topbar"><a href="#/">‹ Case file</a></div>
    <div id="round-view"></div>`,

  update(route) {
    const r = S.rounds.find((x) => x.number === route.arg);
    const el = $('round-view');
    if (!r || !r.released) {
      el.innerHTML = `
        <div class="page-head"><div class="numeral">Round ${roman(route.arg || 0)}</div><h1>Sealed</h1></div>
        <div class="card empty">The host hasn't opened this round yet. ${r && r.releaseAt ? `It unseals at ${timeOf(r.releaseAt)}.` : ''}</div>`;
      return;
    }
    el.innerHTML = `
      <div class="page-head">
        <div class="numeral">Round ${roman(r.number)}</div>
        <h1>${esc(r.title)}</h1>
        ${r.tagline ? `<p>${esc(r.tagline)}</p>` : ''}
      </div>
      <div class="tiles">${r.tiles.map((t, i) => tileHtml(t, i)).join('')}</div>
      <div class="cta stack">
        <a class="btn wide" href="#/statement">Submit Your Answers</a>
        <p class="center muted small">Tap an exhibit to see it up close. Your answers live on the Answers tab; change them as often as you like until the host closes the case.</p>
      </div>`;
  },
};

function tileHtml(t, i) {
  const m = (t.label || '').match(/^(.*\S)\s+(\S{1,3})$/);
  const letter = m ? m[2] : String.fromCharCode(65 + i);
  const kicker = m ? m[1] : t.label;
  const type = t.media?.type === 'video' ? '🎞 Film' : t.media?.type === 'image' ? '📷 Photograph'
    : t.media?.type === 'gallery' ? `📷 ${t.media.items.length} Photographs` : '📜 Document';
  return `
    <button class="tile ${seenTiles.has(t.id) ? 'seen' : ''}" data-tile="${i}" aria-label="${esc(t.label)}: ${esc(t.title)}">
      <span class="t-kicker">${esc(kicker || 'Exhibit')}</span>
      <span class="t-letter">${esc(letter)}</span>
      <span class="t-title">${esc(t.title)}</span>
      <span class="t-type">${type}</span>
    </button>`;
}

// Answer forms: the main questions (whodunnit, motive) first, then each open round's other questions.
function statementGroups() {
  const open = S.rounds.filter((r) => r.released);
  const groups = [];
  const mains = open.flatMap((r) => r.questions.filter((q) => q.main).map((q) => ({ r, q })));
  // Main questions may sit in different rounds; each round's share is filed to that round.
  const byRound = new Map();
  for (const { r, q } of mains) {
    if (!byRound.has(r.id)) byRound.set(r.id, []);
    byRound.get(r.id).push(q);
  }
  for (const [rid, qs] of byRound) groups.push({ key: `main-${rid}`, rid, main: true, questions: qs, locked: S.caseClosed });
  for (const r of open) {
    const qs = r.questions.filter((q) => !q.main);
    if (qs.length) groups.push({ key: `r-${r.id}`, rid: r.id, round: r, questions: qs, locked: r.locked });
  }
  return groups;
}

function groupOf(form) {
  return statementGroups().find((g) => g.key === form.dataset.key);
}

views.statement = {
  signature: '',

  mount: () => `
    <div class="page-head">
      <div class="numeral">Detective's Notebook</div>
      <h1>Your Answers</h1>
      <p>Answer the questions, then tap <b>Submit</b>. Change your mind as often as you like until the host closes the case. The highest total score wins. Nobody will tell you whether you're right until the big reveal.</p>
    </div>
    <div id="st-rounds"></div>`,

  update(route, fresh) {
    const groups = statementGroups();
    const sig = JSON.stringify(groups.map((g) => [g.key, g.locked, g.questions]));
    const host = $('st-rounds');

    if (fresh || sig !== this.signature) {
      // Rebuild, keeping anything typed but not yet submitted.
      const kept = {};
      host.querySelectorAll('form[data-dirty="1"]').forEach((f) => {
        kept[f.dataset.key] = readForm(f, groups.find((x) => x.key === f.dataset.key));
      });
      this.signature = sig;
      host.innerHTML = groups.length
        ? groups.map(statementForm).join('')
        : '<div class="card empty">No questions yet. They appear here once the investigation begins.</div>';
      for (const [key, values] of Object.entries(kept)) {
        const f = host.querySelector(`form[data-key="${key}"]`);
        if (!f) continue;
        fillForm(f, groups.find((x) => x.key === key), values);
        f.dataset.dirty = '1';
      }
    }

    host.querySelectorAll('form[data-key]').forEach((f) => {
      const g = groups.find((x) => x.key === f.dataset.key);
      if (!g) return;
      if (f.dataset.dirty !== '1') {
        fillForm(f, g, Object.fromEntries(g.questions.map((q) => [q.id, S.myAnswers[q.id]?.value || ''])));
      }
      updateFiledLabel(f, g);
    });
  },
};

const jsonList = (v) => { try { const a = JSON.parse(v); return Array.isArray(a) ? a : []; } catch { return []; } };
const jsonMap = (v) => { try { const o = JSON.parse(v); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch { return {}; } };

// The form's answers as the server stores them: multi = JSON list, match = JSON {suspect: motive}.
function readForm(form, g) {
  const out = {};
  if (!g) return out;
  for (const q of g.questions) {
    if (q.type === 'multi') {
      const picks = [...form.querySelectorAll(`input[data-multi="${q.id}"]:checked`)].map((x) => x.value);
      out[q.id] = picks.length ? JSON.stringify(picks) : '';
    } else if (q.type === 'match') {
      const m = {};
      form.querySelectorAll(`input[data-match="${q.id}"]`).forEach((x) => { if (x.value.trim()) m[x.dataset.who] = x.value; });
      out[q.id] = Object.keys(m).length ? JSON.stringify(m) : '';
    } else if (q.type === 'choice') {
      out[q.id] = form.querySelector(`input[data-one="${q.id}"]:checked`)?.value || '';
    } else if (form.elements[q.id]) {
      out[q.id] = form.elements[q.id].value;
    }
  }
  return out;
}

function fillForm(form, g, values) {
  if (!g) return;
  for (const q of g.questions) {
    const v = values[q.id] || '';
    if (q.type === 'multi') {
      const picks = new Set(jsonList(v));
      form.querySelectorAll(`input[data-multi="${q.id}"]`).forEach((x) => { x.checked = picks.has(x.value); });
      updateMultiCount(form, q);
    } else if (q.type === 'choice') {
      form.querySelectorAll(`input[data-one="${q.id}"]`).forEach((x) => { x.checked = x.value === v; });
      updateChosen(form, q.id);
    } else if (q.type !== 'match' && form.elements[q.id]) {
      form.elements[q.id].value = v;
    }
  }
  for (const q of g.questions) if (q.type === 'match') renderMatch(form, q, jsonMap(values[q.id] || ''));
}

function updateMultiCount(form, q) {
  const n = form.querySelectorAll(`input[data-multi="${q.id}"]:checked`).length;
  const el = form.querySelector(`[data-count="${q.id}"]`);
  if (el) el.textContent = n ? ` · ${n} picked` : '';
}

// A one-answer dropdown shows the answer picked.
function updateChosen(form, qid) {
  const el = form.querySelector(`[data-chosen="${qid}"]`);
  if (el) el.textContent = form.querySelector(`input[data-one="${qid}"]:checked`)?.value || 'Choose one';
}

// Picking who has the envelope copies the motive the detective gave that suspect in the
// "match each suspect to a motive" bonus question into the main motive box, unless the box
// holds a motive of their own (anything that isn't one of their bonus motives).
function copyMotive(form, g, qid, who) {
  const q = g?.questions.find((x) => x.id === qid);
  const target = q?.main && g.questions.find((x) => x.main && x.type === 'text');
  const box = target && form.elements[target.id];
  if (!box || box.disabled) return;
  const motives = {};
  for (const r of S.rounds) {
    for (const m of r.questions || []) if (m.type === 'match') Object.assign(motives, jsonMap(S.myAnswers[m.id]?.value || ''));
  }
  // What is typed on the page wins over what was submitted.
  document.querySelectorAll('input[data-match]').forEach((x) => {
    if (x.value.trim()) motives[x.dataset.who] = x.value.trim();
    else delete motives[x.dataset.who];
  });
  const mine = box.value.trim();
  if (mine && !Object.values(motives).includes(mine)) return;
  box.value = motives[who] || '';
}

// One motive box per suspect picked in the source question (live, before submitting too).
function renderMatch(form, q, values) {
  const box = form.querySelector(`[data-matchbox="${q.id}"]`);
  if (!box) return;
  const typed = values || {};
  if (!values) box.querySelectorAll('input[data-match]').forEach((x) => { typed[x.dataset.who] = x.value; });
  const inForm = form.querySelectorAll(`input[data-multi="${q.source}"]`);
  const picks = inForm.length
    ? [...inForm].filter((x) => x.checked).map((x) => x.value)
    : jsonList(S.myAnswers[q.source]?.value || '');
  const locked = box.dataset.locked === '1';
  box.innerHTML = picks.length
    ? picks.map((who) => `
        <label class="mrow"><span>${esc(who)}</span>
          <input data-match="${q.id}" data-who="${esc(who)}" maxlength="200" autocomplete="off" placeholder="Their motive" value="${esc(typed[who] || '')}" ${locked ? 'disabled' : ''}>
        </label>`).join('')
    : '<p class="small muted">Pick your suspects in the question above first.</p>';
}

function statementForm(g) {
  const dis = g.locked ? 'disabled' : '';
  const field = (q) =>
    q.type === 'multi'
      ? `<details class="multi">
           <summary>Select the suspects<span data-count="${q.id}"></span></summary>
           <div class="opts">${q.options.map((o) => `<label><input type="checkbox" data-multi="${q.id}" data-max="${q.max}" value="${esc(o)}" ${dis}> ${esc(o)}</label>`).join('')}</div>
         </details>`
    : q.type === 'match'
      ? `<div class="matchbox" data-matchbox="${q.id}" data-locked="${g.locked ? 1 : 0}"></div>`
    : q.type === 'choice'
      ? `<details class="multi">
           <summary data-chosen="${q.id}">Choose one</summary>
           <div class="opts">${q.options.map((o) => `<label><input type="radio" name="one-${q.id}" data-one="${q.id}" value="${esc(o)}" ${dis}> ${esc(o)}</label>`).join('')}</div>
         </details>`
      : `<input name="${q.id}" maxlength="200" autocomplete="off" placeholder="Your answer" ${g.locked ? 'disabled' : ''}>`;
  const title = g.main ? 'The Two Big Questions' : g.round.questionsTitle || 'Bonus Questions';
  const love = (q) => (q.extra ? ` · +${q.extra} pts if the host loves your answers` : '');
  const pts = (q) =>
    q.anyAnswer
      ? `${q.points} pts in total for answering${love(q)}`
      : q.type === 'multi' && q.penalty
        ? `+${q.points} pts per right suspect · −${q.penalty} pts per wrong one (negative points)${love(q)}`
        : `${q.points} pts${q.type === 'multi' ? ' per suspect' : q.type === 'match' ? ' per motive' : ''}${love(q)}`;
  return `
    <form class="card ${g.main ? 'main-qs' : ''}" data-key="${g.key}" data-rid="${g.rid}">
      <div class="spread">
        <h2 style="margin:0">${esc(title)}</h2>
        <span class="pill ${g.locked ? 'off' : 'on'}">${g.locked ? 'Closed' : 'Open'}</span>
      </div>
      ${g.questions.map((q) => `
        <div class="q">
          <div class="spread prompt"><span>${esc(q.prompt)}</span>${q.points ? `<span class="pts">${pts(q)}</span>` : ''}</div>
          ${field(q)}
          ${S.myAnswers[q.id] ? `<div class="small muted stamp-time">Submitted ${stampOf(S.myAnswers[q.id].at)}</div>` : ''}
        </div>`).join('')}
      ${!g.locked
        ? `<div class="spread" style="margin-top:12px"><span class="filed"></span><button type="submit">Submit</button></div>`
        : `<div class="filed" style="margin-top:10px"></div>`}
    </form>`;
}

function updateFiledLabel(form, g) {
  const el = form.querySelector('.filed');
  if (!el || !g) return;
  if (form.dataset.dirty === '1') {
    el.textContent = 'Not submitted yet';
    el.classList.add('dirty');
    return;
  }
  el.classList.remove('dirty');
  const times = g.questions.map((q) => S.myAnswers[q.id]?.at).filter(Boolean);
  if (g.locked) el.textContent = times.length ? `Closed · final answers submitted ${timeOf(Math.max(...times))}` : 'Closed · nothing was submitted';
  else el.textContent = times.length ? `${times.length} of ${g.questions.length} answered` : 'Nothing submitted yet';
}

// The leaderboard as the host released it: names and totals only.
views.leaderboard = {
  mount: () => `
    <div class="page-head">
      <div class="numeral">The Standings</div>
      <h1>Leaderboard</h1>
      <p id="board-when"></p>
    </div>
    <ol id="board" class="board"></ol>`,

  update() {
    const b = S.leaderboard;
    if (!b) return;
    $('board-when').textContent = `Scores as of ${timeOf(b.at)}. The host updates them.`;
    const medal = ['🥇', '🥈', '🥉'];
    $('board').innerHTML = b.rows.length
      ? b.rows.map((r) => `
          <li class="${r.me ? 'me' : ''}">
            <span class="rank">${r.rank <= 3 ? medal[r.rank - 1] : r.rank}</span>
            <span class="who">${esc(r.name)}${r.me ? ' <span class="you">You</span>' : ''}</span>
            <span class="pts">${r.score} pts</span>
          </li>`).join('')
      : '<li class="empty">No detectives yet.</li>';
  },
};

views.photos = {
  mount: () => `
    <div class="page-head">
      <div class="numeral">Persons of Interest</div>
      <h1>The Usual Suspects</h1>
      <p>Look closely. Any one of them could have done it.</p>
    </div>
    <div id="gallery" class="gallery"></div>`,

  update() {
    $('gallery').innerHTML = S.photos.length
      ? S.photos.map((p) => `
          <figure class="photo">
            <img src="${esc(p.url)}" alt="${esc(p.caption)}" loading="lazy" data-url="${esc(p.url)}" data-cap="${esc(p.caption)}">
            ${p.caption ? `<div class="cap">${esc(p.caption)}</div>` : ''}
          </figure>`).join('')
      : '<div class="empty" style="grid-column:1/-1">No suspects yet. The host is still rounding them up.</div>';
  },
};

// ---------------------------------------------------------------- exhibit viewer

const viewer = { round: null, idx: 0 };

function openViewer(roundNumber, idx, fromEl) {
  viewer.round = roundNumber;
  viewer.idx = idx;
  const v = $('viewer');
  v.classList.add('open');
  if (fromEl) {
    const t = fromEl.getBoundingClientRect();
    const s = v.querySelector('.sheet').getBoundingClientRect();
    v.querySelector('.sheet').style.transformOrigin = `${t.left + t.width / 2 - s.left}px ${t.top + t.height / 2 - s.top}px`;
  }
  showExhibit();
  document.body.style.overflow = 'hidden';
}

function showExhibit() {
  const r = S.rounds.find((x) => x.number === viewer.round);
  if (!r || !r.tiles.length) return closeViewer();
  viewer.idx = (viewer.idx + r.tiles.length) % r.tiles.length;
  const t = r.tiles[viewer.idx];
  $('viewer-kicker').textContent = `Round ${roman(r.number)} · ${t.label}`;
  $('viewer-title').textContent = t.title;
  $('viewer-body').innerHTML =
    (t.media ? `<div class="media ${t.media.type === 'gallery' ? 'stack' : ''}">${mediaHtml(t.media, t.title)}</div>` : '') +
    (t.text ? `<div class="paper">${esc(t.text)}</div>` : '');
  $('viewer-body').scrollTop = 0;
  // Tall images (a stack of screenshots) show at full width and scroll, instead of shrinking to fit.
  $('viewer-body').querySelectorAll('.media img').forEach((img) => {
    const mark = () => img.classList.toggle('tall', img.naturalHeight > img.naturalWidth * 2.5);
    if (img.complete) mark(); else img.addEventListener('load', mark);
  });
  $('viewer-count').textContent = `${viewer.idx + 1} / ${r.tiles.length}`;
  if (!seenTiles.has(t.id)) {
    seenTiles.add(t.id);
    store.set('gp-seen-tiles', [...seenTiles]);
    document.querySelector(`.tile[data-tile="${viewer.idx}"]`)?.classList.add('seen');
  }
}

function closeViewer() {
  $('viewer').classList.remove('open');
  $('viewer-body').innerHTML = ''; // stops any playing film
  document.body.style.overflow = '';
}

$('viewer-close').addEventListener('click', closeViewer);
$('viewer-prev').addEventListener('click', () => { viewer.idx -= 1; showExhibit(); });
$('viewer-next').addEventListener('click', () => { viewer.idx += 1; showExhibit(); });
$('viewer').addEventListener('click', (e) => {
  if (e.target === $('viewer')) return closeViewer();
  const img = e.target.closest('.media img[data-zoom]');
  if (img) openLightbox(img.dataset.zoom, img.alt); // tap a picture to see it full screen
});
document.addEventListener('keydown', (e) => {
  if (!$('viewer').classList.contains('open')) return;
  if (e.key === 'Escape') closeViewer();
  if (e.key === 'ArrowRight') { viewer.idx += 1; showExhibit(); }
  if (e.key === 'ArrowLeft') { viewer.idx -= 1; showExhibit(); }
});

// ---------------------------------------------------------------- events

$('view').addEventListener('click', (e) => {
  if (e.target.closest('#sign-out')) {
    if (!confirm(`Sign out of Detective ${S.me.name}? You can come back as ${S.me.name} on this phone, or join as someone new.`)) return;
    token = null;
    store.set('gp-token', null);
    location.hash = '#/';
    mountedKey = null;
    return refresh();
  }
  const resume = e.target.closest('[data-resume]');
  if (resume) {
    token = resume.dataset.resume;
    store.set('gp-token', token);
    mountedKey = null;
    return refresh().then(() => {
      if (!S.me) {
        $('join-error').textContent = 'That detective is no longer on the case (the host removed them). Join with a name instead.';
      }
    });
  }
  const forget = e.target.closest('[data-forget]');
  if (forget) {
    const who = saved.find((d) => d.token === forget.dataset.forget);
    if (who && !confirm(`Forget Detective ${who.name} on this phone? Their answers stay with the host, but this phone can no longer continue as ${who.name}.`)) return;
    forgetDetective(forget.dataset.forget);
    mountedKey = null;
    return render();
  }
  const tile = e.target.closest('.tile[data-tile]');
  if (tile) return openViewer(parseRoute().arg, Number(tile.dataset.tile), tile);
  const img = e.target.closest('#gallery img[data-url]');
  if (img) {
    e.stopPropagation();
    openLightbox(img.dataset.url, img.dataset.cap, 'Not a clue, old sport! This is simply how our suspects look today.');
  }
});

$('view').addEventListener('input', (e) => {
  const form = e.target.closest('form[data-key]');
  if (!form) return;
  const g = groupOf(form);
  if (e.target.dataset.multi) {
    const qid = e.target.dataset.multi;
    const max = Number(e.target.dataset.max);
    if (e.target.checked && form.querySelectorAll(`input[data-multi="${qid}"]:checked`).length > max) {
      e.target.checked = false;
      toast(`Up to ${max} picks.`);
    }
    const q = g?.questions.find((x) => x.id === qid);
    if (q) updateMultiCount(form, q);
    for (const m of g?.questions || []) if (m.type === 'match' && m.source === qid) renderMatch(form, m);
  }
  if (e.target.dataset.one) {
    updateChosen(form, e.target.dataset.one);
    e.target.closest('details').open = false;
    copyMotive(form, g, e.target.dataset.one, e.target.value);
  }
  form.dataset.dirty = '1';
  updateFiledLabel(form, g);
});
$('view').addEventListener('change', (e) => {
  if (e.target.tagName === 'SELECT') e.target.dispatchEvent(new Event('input', { bubbles: true }));
});

$('view').addEventListener('submit', async (e) => {
  const form = e.target;
  e.preventDefault();

  if (form.id === 'join-form') {
    $('join-error').textContent = '';
    try {
      const r = await api('/api/join', { method: 'POST', body: { name: $('join-name').value } });
      token = r.token;
      store.set('gp-token', token);
      await refresh();
    } catch (err) {
      $('join-error').textContent = err.message;
    }
    return;
  }

  if (form.dataset.key) {
    const btn = form.querySelector('button[type="submit"]');
    const title = form.querySelector('h2')?.textContent.trim() || 'these questions';
    if (!confirm(`Submit your answers to "${title}"?\n\nYou can still change them while this card says Open.`)) return;
    btn.disabled = true;
    try {
      const answers = readForm(form, groupOf(form));
      const res = await api(`/api/answers/${form.dataset.rid}`, { method: 'PUT', body: { answers }, headers: auth() });
      S.myAnswers = res.answers;
      form.dataset.dirty = '';
      updateFiledLabel(form, groupOf(form));
      toast('Answers submitted and time-stamped. Good work, Detective.');
      await refresh();
    } catch (err) {
      toast(err.message);
    } finally {
      btn.disabled = false;
    }
    return;
  }
});

function announce() {
  const latest = S.announcements[0];
  if (!latest) return;
  // Only a newer message pops up: when the host edits or removes one, nothing rings again.
  if (latest.at <= lastAnnouncementAt) return;
  if (!firstLoad && S.me) {
    toast((latest.kind === 'host' ? '📣 ' : '') + latest.text);
    playJingle();
    $('bell').classList.remove('ring');
    void $('bell').offsetWidth;
    $('bell').classList.add('ring');
  }
  lastAnnouncementAt = latest.at;
  store.set('gp-last-ann-at', lastAnnouncementAt);
}

// ---------------------------------------------------------------- the wire's jingle
// Browsers play sound without asking, but only once the guest has touched the page: the first tap
// wakes the sound up. A short honky-tonk piano riff ending on two Charleston hits. (An iPhone on
// silent stays silent.)
let audio = null;

function wakeAudio() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  if (!audio) audio = new AC();
  if (audio.state !== 'running') audio.resume().catch(() => {});
  const blip = audio.createBufferSource(); // iPhones unlock sound only by playing something inside a tap
  blip.buffer = audio.createBuffer(1, 1, 22050);
  blip.connect(audio.destination);
  blip.start(0);
}
['pointerdown', 'touchend', 'keydown'].forEach((ev) => document.addEventListener(ev, wakeAudio, { passive: true }));

const JINGLE = [
  // [midi notes, start (s), length (s), loudness]
  [[76], 0.0, 0.22, 1], [[79], 0.16, 0.2, 0.8], [[81], 0.24, 0.3, 1], [[79], 0.42, 0.18, 0.8],
  [[75], 0.5, 0.07, 0.6], [[76], 0.54, 0.4, 1],
  [[48, 64, 67, 69, 72], 0.8, 0.32, 0.9], // Charleston: hit on one...
  [[48, 60, 64, 67, 69, 76], 1.24, 1.5, 1], // ...and on the "and" of two (a C6 chord)
];

function jingle(ctx, t0) {
  const out = ctx.createDynamicsCompressor();
  const vol = ctx.createGain();
  vol.gain.value = 0.8;
  out.connect(vol).connect(ctx.destination);
  for (const [notes, at, len, loud] of JINGLE) {
    for (const midi of notes) {
      const f = 440 * 2 ** ((midi - 69) / 12);
      const t = t0 + at;
      const env = ctx.createGain();
      const peak = (0.32 * loud) / Math.sqrt(notes.length);
      env.gain.setValueAtTime(0.0001, t);
      env.gain.exponentialRampToValueAtTime(peak, t + 0.006);
      env.gain.exponentialRampToValueAtTime(peak * 0.35, t + 0.12);
      env.gain.exponentialRampToValueAtTime(0.0001, t + len);
      env.connect(out);
      // Two strings a little out of tune with each other (an old upright), plus an octave for brightness.
      for (const [mult, detune, type, lvl] of [[1, -9, 'triangle', 1], [1, 9, 'triangle', 1], [2, 4, 'sine', 0.35]]) {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = type;
        o.frequency.value = f * mult;
        o.detune.value = detune;
        g.gain.value = lvl;
        o.connect(g).connect(env);
        o.start(t);
        o.stop(t + len + 0.05);
      }
    }
  }
}

function playJingle() {
  if (audio && audio.state === 'running') jingle(audio, audio.currentTime + 0.05);
}

function tick() {
  if (S) updateClock();
  document.querySelectorAll('[data-until]').forEach((el) => {
    el.textContent = countdown(Number(el.dataset.until) - serverNow());
  });
}
setInterval(tick, 1000);

subscribe(refresh);
