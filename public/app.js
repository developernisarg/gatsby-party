// Guest page: a small hash-routed app.
//   #/            case file + rounds        #/round/N       the six exhibits of round N
//   #/statement   answers for every round    #/standings     live leaderboard
//   #/photos      photo wall

const store = {
  get: (k, d = null) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};

let token = store.get('gp-token');
let S = null; // latest state from the server
let clockOffset = 0;
let mountedKey = null;
let lastAnnouncement = store.get('gp-last-ann');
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
    token = null; // the Inspector removed this guest, or the party was reset
    store.set('gp-token', null);
  }
  render();
  announce();
  firstLoad = false;
}

function render() {
  if (!S) return;
  let route = parseRoute();
  if (!S.me && route.name !== 'home') {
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
  $('tab-standings').classList.toggle('hidden', !S.leaderboardVisible);
  const tab = route.name === 'round' ? 'home' : route.name;
  document.querySelectorAll('#tabs a').forEach((a) => a.classList.toggle('active', a.dataset.tab === tab));
  tick();
}

window.addEventListener('hashchange', render);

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
    <article class="paper"><div class="stamp">OPEN</div><div id="h-intro"></div></article>
    ${S.me
      ? `<p class="center muted small">On the record as <span class="deco">${esc(S.me.name)}</span></p>
         <h2 class="center">The Evidence</h2>
         <div class="rounds" id="h-rounds"></div>
         <div class="cta stack" id="h-links"></div>
         <div class="card"><h3>From the Wire</h3><ul class="feed" id="h-feed"></ul></div>`
      : `<form class="card" id="join-form">
           <h2>For the Record</h2>
           <p class="muted">Every witness gives a name. Aliases are permitted, provided they are amusing.</p>
           <label for="join-name">Your name</label>
           <div class="row">
             <input id="join-name" class="grow" maxlength="30" autocomplete="nickname" placeholder="e.g. Daisy Fay" required>
             <button type="submit">Sign the Register</button>
           </div>
           <div class="feedback bad" id="join-error"></div>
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
    const after = S.leaderboardAfterRound;
    $('h-links').innerHTML =
      (anyOpen ? '<a class="btn wide" href="#/statement">File Your Statement</a>' : '') +
      (S.leaderboardVisible
        ? '<a class="btn wide ghost" href="#/standings">The Standings · Live</a>'
        : after > 0 ? `<p class="center muted small">Standings go to print once Round ${roman(after)} opens.</p>` : '');

    $('h-feed').innerHTML = S.announcements.length
      ? S.announcements.slice(0, 6).map((a) => `<li><time>${timeOf(a.at)}</time>${esc(a.text)}</li>`).join('')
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
        ? `<div class="status ${r.locked ? 'closed' : 'open'}">${r.locked ? 'Closed · statements final' : `Open · ${r.tiles.length} exhibits`}</div>`
        : `<div class="status muted">${r.releaseAt
            ? `Unsealed at ${timeOf(r.releaseAt)} · in <span data-until="${r.releaseAt}"></span>`
            : 'Sealed by order of the Inspector'}</div>`}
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
        <div class="card empty">This evidence is still in the Inspector's drawer. ${r && r.releaseAt ? `It unseals at ${timeOf(r.releaseAt)}.` : ''}</div>`;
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
        <a class="btn wide" href="#/statement/${r.number}">Enter Your Answers</a>
        <p class="center muted small">${r.locked
          ? 'The Inspector has closed this round. Statements for it are final.'
          : 'One statement covers every round. Amend it as often as you like until the Inspector closes the round.'}</p>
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

views.statement = {
  signature: '',

  mount: () => `
    <div class="page-head">
      <div class="numeral">To the Department</div>
      <h1>Your Statement</h1>
      <p>The Department will not tell you whether you are right. That is what the morning papers are for.</p>
    </div>
    <div id="st-rounds"></div>`,

  update(route, fresh) {
    const open = S.rounds.filter((r) => r.released);
    const sig = JSON.stringify(open.map((r) => [r.id, r.locked, r.questions]));
    const host = $('st-rounds');

    if (fresh || sig !== this.signature) {
      // Rebuild, keeping anything typed but not yet filed.
      const kept = {};
      host.querySelectorAll('form[data-dirty="1"]').forEach((f) => {
        kept[f.dataset.rid] = Object.fromEntries(new FormData(f));
      });
      this.signature = sig;
      host.innerHTML = open.length
        ? open.map(statementForm).join('')
        : '<div class="card empty">No evidence has been released yet. The Department appreciates your enthusiasm.</div>';
      for (const [rid, values] of Object.entries(kept)) {
        const f = host.querySelector(`form[data-rid="${rid}"]`);
        if (!f) continue;
        for (const [k, v] of Object.entries(values)) if (f.elements[k]) f.elements[k].value = v;
        f.dataset.dirty = '1';
      }
      if (fresh && route.arg) document.getElementById(`st-${route.arg}`)?.scrollIntoView({ block: 'start' });
    }

    host.querySelectorAll('form[data-rid]').forEach((f) => {
      const r = open.find((x) => x.id === f.dataset.rid);
      if (!r) return;
      if (f.dataset.dirty !== '1') {
        for (const q of r.questions) if (f.elements[q.id]) f.elements[q.id].value = S.myAnswers[q.id]?.value || '';
      }
      updateFiledLabel(f, r);
    });
  },
};

function statementForm(r) {
  const field = (q) =>
    q.type === 'choice'
      ? `<select name="${q.id}" ${r.locked ? 'disabled' : ''}>
           <option value="">Choose one…</option>
           ${q.options.map((o) => `<option>${esc(o)}</option>`).join('')}
         </select>`
      : `<input name="${q.id}" maxlength="200" autocomplete="off" placeholder="Your answer" ${r.locked ? 'disabled' : ''}>`;
  return `
    <form class="card" id="st-${r.number}" data-rid="${r.id}">
      <div class="spread">
        <h2 style="margin:0">Round ${roman(r.number)} · ${esc(r.title)}</h2>
        <span class="pill ${r.locked ? 'off' : 'on'}">${r.locked ? 'Closed' : 'Open'}</span>
      </div>
      ${r.questions.length
        ? r.questions.map((q) => `
            <div class="q">
              <div class="spread prompt"><span>${esc(q.prompt)}</span><span class="pts">${q.points} pts</span></div>
              ${field(q)}
            </div>`).join('')
        : '<p class="muted">No questions for this round. Enjoy the evidence.</p>'}
      ${r.questions.length && !r.locked
        ? `<div class="spread" style="margin-top:12px"><span class="filed"></span><button type="submit">File Statement</button></div>`
        : `<div class="filed" style="margin-top:10px"></div>`}
    </form>`;
}

function updateFiledLabel(form, r) {
  const el = form.querySelector('.filed');
  if (!el) return;
  if (form.dataset.dirty === '1') {
    el.textContent = 'Unfiled changes';
    el.classList.add('dirty');
    return;
  }
  el.classList.remove('dirty');
  const times = r.questions.map((q) => S.myAnswers[q.id]?.at).filter(Boolean);
  if (r.locked) el.textContent = times.length ? `Closed · final statement filed ${timeOf(Math.max(...times))}` : 'Closed · nothing was filed';
  else el.textContent = times.length ? `Filed ${timeOf(Math.max(...times))} · ${times.length} of ${r.questions.length} answered` : 'Nothing filed yet';
}

views.standings = {
  mount: () => `
    <div class="page-head">
      <div class="numeral">The Morning Papers</div>
      <h1>Standings</h1>
      <p>Who is cracking the case, and who is merely enjoying the canapés.</p>
    </div>
    <div id="sd-body"></div>`,

  update() {
    const el = $('sd-body');
    if (!S.leaderboardVisible) {
      const n = S.leaderboardAfterRound;
      el.innerHTML = `<div class="card empty">The papers have not gone to print. ${n > 0 ? `Standings appear once Round ${roman(n)} opens.` : ''}</div>`;
      return;
    }
    el.innerHTML = `
      <div class="card">
        <div class="spread" style="margin-bottom:6px"><h2 style="margin:0">The Detectives</h2><span class="live">Live</span></div>
        <div class="scroll-x">
          <table>
            <thead><tr><th></th><th>Witness</th><th class="num">Answers</th><th class="num">Points</th></tr></thead>
            <tbody>${S.leaderboard.length
              ? S.leaderboard.map((p, i) => `
                  <tr class="${p.id === S.me.id ? 'me' : ''}">
                    <td class="rank">${i < 3 ? ['🥇', '🥈', '🥉'][i] : i + 1}</td>
                    <td>${esc(p.name)}</td><td class="num">${p.filed}</td><td class="num">${p.score}</td>
                  </tr>`).join('')
              : '<tr><td colspan="4" class="empty">No witnesses yet.</td></tr>'}</tbody>
          </table>
        </div>
      </div>`;
  },
};

views.photos = {
  mount: () => `
    <div class="page-head">
      <div class="numeral">The Society Pages</div>
      <h1>Photographs</h1>
      <p>Taken at the scene. Admissible in the gossip column only.</p>
    </div>
    <form class="card" id="photo-form">
      <input id="photo-file" type="file" accept="image/*" required>
      <label for="photo-caption">Caption</label>
      <input id="photo-caption" maxlength="140" placeholder="The accused, pictured enjoying a sidecar">
      <div class="row" style="margin-top:12px">
        <button type="submit" id="photo-btn">Submit to the Papers</button>
        <span id="photo-status" class="small muted"></span>
      </div>
    </form>
    <div id="gallery" class="gallery"></div>`,

  update() {
    $('gallery').innerHTML = S.photos.length
      ? S.photos.map((p) => `
          <figure class="photo">
            <img src="${esc(p.url)}" alt="${esc(p.caption)}" loading="lazy" data-url="${esc(p.url)}" data-cap="${esc(p.caption)}">
            ${p.caption ? `<div class="cap">${esc(p.caption)}</div>` : ''}
            <div class="by">${esc(p.by)} · ${timeOf(p.at)}</div>
          </figure>`).join('')
      : '<div class="empty" style="grid-column:1/-1">No photographs yet. The society pages are, for once, empty.</div>';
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
  const tile = e.target.closest('.tile[data-tile]');
  if (tile) return openViewer(parseRoute().arg, Number(tile.dataset.tile), tile);
  const img = e.target.closest('#gallery img[data-url]');
  if (img) {
    e.stopPropagation();
    openLightbox(img.dataset.url, img.dataset.cap);
  }
});

$('view').addEventListener('input', (e) => {
  const form = e.target.closest('form[data-rid]');
  if (!form) return;
  form.dataset.dirty = '1';
  const r = S.rounds.find((x) => x.id === form.dataset.rid);
  if (r) updateFiledLabel(form, r);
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

  if (form.dataset.rid) {
    const btn = form.querySelector('button[type="submit"]');
    btn.disabled = true;
    try {
      const answers = Object.fromEntries(new FormData(form));
      const res = await api(`/api/answers/${form.dataset.rid}`, { method: 'PUT', body: { answers }, headers: auth() });
      S.myAnswers = res.answers;
      form.dataset.dirty = '';
      updateFiledLabel(form, S.rounds.find((x) => x.id === form.dataset.rid));
      toast('Statement filed. The Department thanks you for your candour.');
      await refresh();
    } catch (err) {
      toast(err.message);
    } finally {
      btn.disabled = false;
    }
    return;
  }

  if (form.id === 'photo-form') {
    const file = $('photo-file').files[0];
    if (!file) return;
    $('photo-btn').disabled = true;
    $('photo-status').textContent = 'Developing…';
    try {
      const fd = new FormData();
      fd.append('caption', $('photo-caption').value);
      fd.append('photo', await shrinkImage(file));
      await api('/api/photos', { method: 'POST', body: fd, headers: auth() });
      form.reset();
      $('photo-status').textContent = '';
      toast('Photograph submitted to the papers.');
    } catch (err) {
      $('photo-status').textContent = err.message;
    } finally {
      $('photo-btn').disabled = false;
    }
  }
});

function announce() {
  const latest = S.announcements[0];
  if (!latest) return;
  if (latest.id !== lastAnnouncement && !firstLoad && S.me) {
    toast((latest.kind === 'host' ? '📣 ' : '') + latest.text);
  }
  lastAnnouncement = latest.id;
  store.set('gp-last-ann', lastAnnouncement);
}

function tick() {
  document.querySelectorAll('[data-until]').forEach((el) => {
    el.textContent = countdown(Number(el.dataset.until) - serverNow());
  });
}
setInterval(tick, 1000);

subscribe(refresh);
