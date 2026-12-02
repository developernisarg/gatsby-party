// Guest page.

const $ = (id) => document.getElementById(id);
const store = {
  get: (k, d = null) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};

let token = store.get('gp-token');
let state = null;
let activeView = 'clues';
let seen = store.get('gp-seen', { clues: 0, puzzles: 0, photos: 0 });
let lastAnnouncement = store.get('gp-last-ann');
let firstLoad = true;

const authHeaders = () => (token ? { 'x-token': token } : {});

async function refresh() {
  try {
    state = await api('/api/state', { headers: authHeaders() });
  } catch {
    return;
  }
  render();
}

function render() {
  $('title').textContent = state.title;
  $('intro').textContent = state.intro;
  $('intro-join').textContent = state.intro;

  const joined = !!state.me;
  $('join').classList.toggle('hidden', joined);
  $('app').classList.toggle('hidden', !joined);
  $('tabs').classList.toggle('hidden', !joined);
  if (!joined) return;

  $('me-name').textContent = state.me.name;
  $('me-score').textContent = state.me.score;

  renderClues();
  renderPuzzles();
  renderGallery();
  renderScores();
  announce();
  updateBadges();
  firstLoad = false;
}

function renderClues() {
  const el = $('clues');
  if (!state.clues.length) {
    el.innerHTML = '<div class="card empty">No clues yet. Keep your ears open and your glass full.</div>';
    return;
  }
  const before = el.querySelectorAll('.clue').length;
  el.innerHTML = state.clues
    .map((c, i) => `
      <div class="card clue ${!firstLoad && i >= before ? 'new' : ''}">
        <div class="num"><span>${i + 1}</span></div>
        <div><div>${esc(c.text)}</div><div class="small muted">Released ${timeOf(c.releasedAt)}</div></div>
      </div>`)
    .join('');
}

function renderPuzzles() {
  const el = $('puzzles');
  // Keep whatever a guest is typing across live refreshes.
  const typed = {};
  el.querySelectorAll('input[data-id]').forEach((i) => (typed[i.dataset.id] = i.value));
  const focused = document.activeElement?.dataset?.id;

  if (!state.puzzles.length) {
    el.innerHTML = '<div class="card empty">The host has not revealed any puzzles yet.</div>';
    return;
  }
  el.innerHTML = state.puzzles
    .map((p) => `
      <div class="card puzzle ${p.solved ? 'solved' : ''}" id="pz-${p.id}">
        <div class="spread">
          <h3>${esc(p.title)}</h3>
          <span class="pts">${p.points} pts</span>
        </div>
        <div class="prompt">${esc(p.prompt)}</div>
        ${p.solved
          ? '<div class="status">✓ Solved</div>'
          : `<form class="row guess" data-id="${p.id}">
               <input class="grow" data-id="${p.id}" placeholder="Your answer" autocomplete="off" autocapitalize="off">
               <button type="submit">Guess</button>
             </form>
             <div class="feedback" id="fb-${p.id}"></div>`}
        <div class="small muted">${p.solvedCount} solved${p.firstSolver ? ` · first: ${esc(p.firstSolver)}` : ' · first solver earns a bonus'}</div>
      </div>`)
    .join('');

  el.querySelectorAll('input[data-id]').forEach((i) => {
    if (typed[i.dataset.id]) i.value = typed[i.dataset.id];
    if (focused === i.dataset.id) i.focus();
  });
}

$('puzzles').addEventListener('submit', async (e) => {
  const form = e.target.closest('form.guess');
  if (!form) return;
  e.preventDefault();
  const id = form.dataset.id;
  const input = form.querySelector('input');
  const fb = $(`fb-${id}`);
  const btn = form.querySelector('button');
  if (!input.value.trim()) return;
  btn.disabled = true;
  try {
    const r = await api(`/api/puzzles/${id}/guess`, { method: 'POST', body: { answer: input.value }, headers: authHeaders() });
    if (r.correct) {
      toast(r.first ? `First to solve! +${r.points} points` : `Correct! +${r.points ?? 0} points`);
      await refresh();
    } else {
      fb.textContent = 'Not quite, old sport.';
      fb.className = 'feedback bad';
      $(`pz-${id}`).classList.remove('shake');
      void $(`pz-${id}`).offsetWidth;
      $(`pz-${id}`).classList.add('shake');
    }
  } catch (err) {
    fb.textContent = err.message;
    fb.className = 'feedback bad';
  } finally {
    btn.disabled = false;
  }
});

function renderGallery() {
  const el = $('gallery');
  if (!state.photos.length) {
    el.innerHTML = '<div class="empty" style="grid-column:1/-1">No photographs yet. Be the first!</div>';
    return;
  }
  el.innerHTML = state.photos
    .map((p) => `
      <figure class="photo" style="margin:0">
        <img src="${esc(p.url)}" alt="${esc(p.caption)}" loading="lazy" data-url="${esc(p.url)}" data-cap="${esc(p.caption)}">
        ${p.caption ? `<div class="cap">${esc(p.caption)}</div>` : ''}
        <div class="by">${esc(p.by)} · ${timeOf(p.at)}</div>
      </figure>`)
    .join('');
}

$('gallery').addEventListener('click', (e) => {
  const img = e.target.closest('img[data-url]');
  if (img) {
    e.stopPropagation();
    openLightbox(img.dataset.url, img.dataset.cap);
  }
});

$('photo-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const file = $('photo-file').files[0];
  if (!file) return;
  $('photo-btn').disabled = true;
  $('photo-status').textContent = 'Developing…';
  try {
    const fd = new FormData();
    fd.append('caption', $('photo-caption').value);
    fd.append('photo', await shrinkImage(file));
    await api('/api/photos', { method: 'POST', body: fd, headers: authHeaders() });
    $('photo-form').reset();
    $('photo-status').textContent = '';
    toast('Photograph added to the gallery!');
  } catch (err) {
    $('photo-status').textContent = err.message;
  } finally {
    $('photo-btn').disabled = false;
  }
});

function renderScores() {
  $('board').innerHTML = state.leaderboard.length
    ? state.leaderboard
        .map((p, i) => `
          <tr class="${p.id === state.me.id ? 'me' : ''}">
            <td class="rank">${i < 3 ? ['🥇', '🥈', '🥉'][i] : i + 1}</td>
            <td>${esc(p.name)}</td><td>${p.solved}</td><td>${p.score}</td>
          </tr>`)
        .join('')
    : '<tr><td colspan="4" class="empty">No guests yet.</td></tr>';

  $('feed').innerHTML = state.announcements.length
    ? state.announcements.map((a) => `<li><time>${timeOf(a.at)}</time>${a.kind === 'host' ? '📣 ' : ''}${esc(a.text)}</li>`).join('')
    : '<li class="empty">The evening is young.</li>';
}

function announce() {
  const latest = state.announcements[0];
  if (!latest) return;
  if (latest.id !== lastAnnouncement && !firstLoad) {
    const isMine = latest.kind === 'solve' && latest.text.startsWith(state.me.name + ' ');
    if (!isMine) toast((latest.kind === 'host' ? '📣 ' : '') + latest.text);
  }
  lastAnnouncement = latest.id;
  store.set('gp-last-ann', lastAnnouncement);
}

function counts() {
  return { clues: state.clues.length, puzzles: state.puzzles.length, photos: state.photos.length };
}

function updateBadges() {
  const c = counts();
  seen[activeView] = c[activeView] ?? seen[activeView];
  store.set('gp-seen', seen);
  for (const k of ['clues', 'puzzles', 'photos']) {
    const n = c[k] - (seen[k] || 0);
    const b = $(`badge-${k}`);
    b.textContent = n;
    b.classList.toggle('hidden', n <= 0);
  }
}

$('tabs').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-view]');
  if (!btn) return;
  activeView = btn.dataset.view;
  document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('active', b === btn));
  document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === `view-${activeView}`));
  window.scrollTo({ top: 0 });
  if (state) updateBadges();
});

$('join-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('join-error').textContent = '';
  try {
    const r = await api('/api/join', { method: 'POST', body: { name: $('name').value } });
    token = r.token;
    store.set('gp-token', token);
    seen = { clues: 0, puzzles: 0, photos: 0 };
    firstLoad = true;
    await refresh();
  } catch (err) {
    $('join-error').textContent = err.message;
  }
});

subscribe(refresh);
