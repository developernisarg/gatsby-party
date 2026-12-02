// Host console.

const $ = (id) => document.getElementById(id);
let pin = sessionStorage.getItem('gp-host-pin') || '';
let state = null;
let editingId = null;
let partyFormDirty = false;

const hostApi = (path, opts = {}) => api('/api/host' + path, { ...opts, headers: { 'x-host-pin': pin } });

async function refresh() {
  if (!pin) return;
  try {
    state = await hostApi('/state');
  } catch (err) {
    if (err.status === 401) {
      pin = '';
      sessionStorage.removeItem('gp-host-pin');
      $('login').classList.remove('hidden');
      $('console').classList.add('hidden');
      $('login-error').textContent = 'Wrong PIN.';
    }
    return;
  }
  $('login').classList.add('hidden');
  $('console').classList.remove('hidden');
  render();
}

function render() {
  $('title').textContent = state.title;
  $('guest-url').textContent = location.origin;
  if (!partyFormDirty) {
    $('party-title').value = state.title;
    $('party-intro').value = state.intro;
  }

  // Clues
  const released = state.clues.filter((c) => c.released).length;
  $('clue-count').textContent = `${released} of ${state.clues.length} released`;
  $('clue-list').innerHTML = state.clues.length
    ? state.clues
        .map((c, i) => `
          <div class="host-item">
            <div class="spread">
              <span class="pill ${c.released ? 'on' : 'off'}">${c.released ? 'Released ' + timeOf(c.releasedAt) : 'Hidden'}</span>
              <div class="row">
                <button class="small ${c.released ? 'ghost' : ''}" data-act="clue-toggle" data-id="${c.id}">${c.released ? 'Hide' : 'Release'}</button>
                <button class="small ghost" data-act="clue-edit" data-id="${c.id}">Edit</button>
                <button class="small danger" data-act="clue-del" data-id="${c.id}">Delete</button>
              </div>
            </div>
            <div style="margin-top:6px">${i + 1}. ${esc(c.text)}</div>
          </div>`)
        .join('')
    : '<div class="empty">No clues yet.</div>';

  // Puzzles
  $('puzzle-list').innerHTML = state.puzzles.length
    ? state.puzzles
        .map((p) => `
          <div class="host-item">
            <div class="spread">
              <h3 style="margin:0">${esc(p.title)} <span class="pts small">${p.points} pts</span></h3>
              <span class="pill ${p.released ? 'on' : 'off'}">${p.released ? 'Visible' : 'Hidden'}</span>
            </div>
            <div class="prompt small">${esc(p.prompt)}</div>
            <div class="answers">Answers: ${p.answers.map(esc).join(' · ')}</div>
            <div class="small muted">Solved by: ${p.solvedBy.length ? p.solvedBy.map((id) => esc(nameOf(id))).join(', ') : 'nobody yet'}</div>
            <div class="row" style="margin-top:8px">
              <button class="small ${p.released ? 'ghost' : ''}" data-act="pz-toggle" data-id="${p.id}">${p.released ? 'Hide' : 'Release'}</button>
              <button class="small ghost" data-act="pz-edit" data-id="${p.id}">Edit</button>
              <button class="small danger" data-act="pz-del" data-id="${p.id}">Delete</button>
            </div>
          </div>`)
        .join('')
    : '<div class="empty">No puzzles yet.</div>';

  // Players
  $('player-list').innerHTML = state.leaderboard.length
    ? state.leaderboard
        .map((p, i) => `
          <tr>
            <td class="rank">${i + 1}</td><td>${esc(p.name)}</td><td>${p.solved}</td><td>${p.score}</td>
            <td style="text-align:right;white-space:nowrap">
              <button class="small ghost" data-act="pts" data-id="${p.id}" data-delta="5">+5</button>
              <button class="small ghost" data-act="pts" data-id="${p.id}" data-delta="-5">−5</button>
              <button class="small danger" data-act="player-del" data-id="${p.id}" data-name="${esc(p.name)}">✕</button>
            </td>
          </tr>`)
        .join('')
    : '<tr><td colspan="5" class="empty">No guests have joined yet.</td></tr>';

  // Photos
  $('photo-list').innerHTML = state.photos.length
    ? state.photos
        .slice()
        .reverse()
        .map((p) => `
          <figure class="photo" style="margin:0">
            <img src="${esc(p.url)}" alt="${esc(p.caption)}" loading="lazy">
            ${p.caption ? `<div class="cap">${esc(p.caption)}</div>` : ''}
            <div class="by">${esc(p.by)} · ${timeOf(p.at)}</div>
            <button class="small danger" style="margin-top:6px;width:100%" data-act="photo-del" data-id="${p.id}">Remove</button>
          </figure>`)
        .join('')
    : '<div class="empty" style="grid-column:1/-1">No photos yet.</div>';

  $('feed').innerHTML = state.announcements.length
    ? state.announcements.slice(-30).reverse().map((a) => `<li><time>${timeOf(a.at)}</time>${esc(a.text)}</li>`).join('')
    : '<li class="empty">Quiet so far.</li>';
}

function nameOf(id) {
  return state.players.find((p) => p.id === id)?.name || 'Departed guest';
}

async function act(fn, okMsg) {
  try {
    await fn();
    if (okMsg) toast(okMsg);
    await refresh();
  } catch (err) {
    toast(err.message);
  }
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-act]');
  if (!b) return;
  const id = b.dataset.id;
  switch (b.dataset.act) {
    case 'clue-toggle': {
      const c = state.clues.find((x) => x.id === id);
      return act(() => hostApi(`/clues/${id}`, { method: 'PUT', body: { released: !c.released } }), c.released ? 'Clue hidden' : 'Clue released!');
    }
    case 'clue-edit': {
      const c = state.clues.find((x) => x.id === id);
      const text = prompt('Edit clue', c.text);
      if (text !== null) act(() => hostApi(`/clues/${id}`, { method: 'PUT', body: { text } }), 'Clue saved');
      return;
    }
    case 'clue-del':
      if (confirm('Delete this clue?')) act(() => hostApi(`/clues/${id}`, { method: 'DELETE' }), 'Clue deleted');
      return;
    case 'pz-toggle': {
      const p = state.puzzles.find((x) => x.id === id);
      return act(() => hostApi(`/puzzles/${id}`, { method: 'PUT', body: { released: !p.released } }), p.released ? 'Puzzle hidden' : 'Puzzle released!');
    }
    case 'pz-edit':
      return openEditor(state.puzzles.find((x) => x.id === id));
    case 'pz-del':
      if (confirm('Delete this puzzle? Points already earned stay with the guests.')) act(() => hostApi(`/puzzles/${id}`, { method: 'DELETE' }), 'Puzzle deleted');
      return;
    case 'pts':
      return act(() => hostApi(`/players/${id}/points`, { method: 'POST', body: { delta: Number(b.dataset.delta) } }));
    case 'player-del':
      if (confirm(`Remove ${b.dataset.name} from the party? Their score is lost.`)) act(() => hostApi(`/players/${id}`, { method: 'DELETE' }), 'Guest removed');
      return;
    case 'photo-del':
      if (confirm('Remove this photo for everyone?')) act(() => hostApi(`/photos/${id}`, { method: 'DELETE' }), 'Photo removed');
      return;
  }
});

$('login-form').addEventListener('submit', (e) => {
  e.preventDefault();
  pin = $('pin').value.trim();
  sessionStorage.setItem('gp-host-pin', pin);
  $('login-error').textContent = '';
  refresh();
});

$('announce-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const text = $('announce-text').value;
  act(async () => {
    await hostApi('/announce', { method: 'POST', body: { text } });
    $('announce-text').value = '';
  }, 'Announced');
});

$('clue-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const released = e.submitter?.dataset.release === '1';
  const text = $('clue-text').value;
  act(async () => {
    await hostApi('/clues', { method: 'POST', body: { text, released } });
    $('clue-text').value = '';
  }, released ? 'Clue released!' : 'Clue saved (hidden)');
});

$('party-form').addEventListener('input', () => (partyFormDirty = true));
$('party-form').addEventListener('submit', (e) => {
  e.preventDefault();
  act(async () => {
    await hostApi('/party', { method: 'PUT', body: { title: $('party-title').value, intro: $('party-intro').value } });
    partyFormDirty = false;
  }, 'Saved');
});

function openEditor(p) {
  editingId = p ? p.id : null;
  $('editor-title').textContent = p ? 'Edit Puzzle' : 'New Puzzle';
  $('pz-title').value = p?.title || '';
  $('pz-prompt').value = p?.prompt || '';
  $('pz-answers').value = p ? p.answers.join('\n') : '';
  $('pz-points').value = p?.points ?? 10;
  $('pz-released').checked = !!p?.released;
  $('editor-error').textContent = '';
  $('editor').classList.add('open');
}
const closeEditor = () => $('editor').classList.remove('open');
$('new-puzzle').addEventListener('click', () => openEditor(null));
$('editor-cancel').addEventListener('click', closeEditor);

$('puzzle-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const body = {
    title: $('pz-title').value,
    prompt: $('pz-prompt').value,
    answers: $('pz-answers').value,
    points: $('pz-points').value,
    released: $('pz-released').checked,
  };
  try {
    if (editingId) await hostApi(`/puzzles/${editingId}`, { method: 'PUT', body });
    else await hostApi('/puzzles', { method: 'POST', body });
    closeEditor();
    toast('Puzzle saved');
    refresh();
  } catch (err) {
    $('editor-error').textContent = err.message;
  }
});

subscribe(refresh);
