// The host's desk (admin).

let pin = sessionStorage.getItem('gp-admin-pin') || '';
let A = null; // latest admin state
let built = false;
let clockOffset = 0;
let editing = null; // { rid, qid } while the question editor is open

const pinHeader = () => ({ 'x-admin-pin': pin });
const adminApi = (path, opts = {}) => api('/api/admin' + path, { ...opts, headers: pinHeader() });
const serverNow = () => Date.now() + clockOffset;
const roundById = (id) => A.rounds.find((r) => r.id === id);

function toLocalInput(ms) {
  const d = new Date(ms);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

async function refresh() {
  if (!pin) return;
  try {
    A = await adminApi('/state');
  } catch (err) {
    if (err.status === 401) {
      pin = '';
      sessionStorage.removeItem('gp-admin-pin');
      $('login').classList.remove('hidden');
      $('desk').classList.add('hidden');
      $('login-error').textContent = err.message;
    }
    return;
  }
  clockOffset = A.serverNow - Date.now();
  $('login').classList.add('hidden');
  $('desk').classList.remove('hidden');
  render();
}

function render() {
  $('a-title').textContent = A.caseInfo.title;
  $('guest-url').textContent = location.origin;
  if (!built) {
    buildRounds();
    built = true;
  }
  A.rounds.forEach(updateRound);
  renderStandings();
  renderGrid();
  renderPhotos();
  fill($('case-form'), A.caseInfo);
  $('feed').innerHTML = A.announcements.length
    ? A.announcements.map((a) => `<li><time>${timeOf(a.at)}</time>${esc(a.text)}</li>`).join('')
    : '<li class="empty">Nothing on the wire yet.</li>';
  tick();
}

// Fill a form from data unless the host is part-way through editing it.
function fill(form, data) {
  if (form.dataset.dirty === '1') return;
  for (const el of form.elements) {
    if (el.name && el.type !== 'file' && data[el.name] !== undefined) el.value = data[el.name] ?? '';
  }
}

// ---------------------------------------------------------------- rounds

function buildRounds() {
  $('rounds').innerHTML = A.rounds
    .map(
      (r, i) => `
      <details class="round-admin" id="r-${r.id}" ${i === 0 ? 'open' : ''}>
        <summary><h2>Round ${roman(r.number)} · <span class="r-title"></span></h2><span class="r-pill"></span></summary>
        <div class="round-body">
          <div class="r-controls"></div>

          <form class="sub r-schedule" data-rid="${r.id}" data-kind="schedule">
            <h3>Release on a timer</h3>
            <div class="row">
              <input type="datetime-local" name="at" class="grow">
              <button type="submit" class="small">Schedule</button>
              <button type="button" class="small ghost" data-act="unschedule" data-rid="${r.id}">Clear timer</button>
            </div>
            <p class="small muted">The round opens by itself at this time (this device's clock). You can still release it by hand.</p>
          </form>

          <form class="sub r-meta" data-rid="${r.id}" data-kind="meta">
            <h3>Title &amp; tagline</h3>
            <label>Title</label><input name="title" maxlength="160">
            <label>Tagline</label><input name="tagline" maxlength="300">
            <label>Heading of its questions on the Answers page (empty = "Bonus Questions")</label><input name="questionsTitle" maxlength="80">
            <div style="margin-top:10px"><button type="submit" class="small">Save</button></div>
          </form>

          <div class="sub">
            <h3>Exhibits</h3>
            <p class="small muted">Each tile can hold text, an image or a video (MP4 plays everywhere; iPhone .MOV may not play on Android).</p>
            <div class="tile-editors">${r.tiles.map((t, j) => tileEditor(r, t, j)).join('')}</div>
          </div>

          <div class="sub">
            <div class="spread"><h3 style="margin:0">Questions</h3><button class="small ghost" data-act="q-new" data-rid="${r.id}">+ Add question</button></div>
            <div class="r-questions" style="margin-top:8px"></div>
          </div>
        </div>
      </details>`
    )
    .join('');
}

function tileEditor(r, t, j) {
  return `
    <form class="tile-editor" data-rid="${r.id}" data-tid="${t.id}" data-kind="tile">
      <div class="spread"><strong class="deco">Tile ${j + 1}</strong><span class="small muted t-type"></span></div>
      <label>Label</label><input name="label" maxlength="60">
      <label>Title</label><input name="title" maxlength="160">
      <label>Text</label><textarea name="text" rows="4" maxlength="6000"></textarea>
      <div class="preview"></div>
      <div class="row" style="margin-top:10px">
        <label class="btn small ghost" style="margin:0">Upload image / video (several images = gallery)<input type="file" accept="image/*,video/*" multiple hidden data-act="media"></label>
        <button type="button" class="small danger t-del" data-act="media-del">Remove media</button>
        <button type="submit" class="small">Save text</button>
      </div>
      <div class="progress hidden"><div></div></div>
      <div class="feedback small t-msg"></div>
    </form>`;
}

function updateRound(r) {
  const box = $(`r-${r.id}`);
  box.querySelector('.r-title').textContent = r.title;
  box.querySelector('.r-pill').outerHTML = `<span class="r-pill pill ${r.released ? (r.locked ? 'warn' : 'on') : 'off'}">${
    r.released ? (r.locked ? 'Open · answers closed' : 'Open') : r.releaseAt ? 'Timer set' : 'Sealed'
  }</span>`;

  box.querySelector('.r-controls').innerHTML = r.released
    ? `<p>Open since ${timeOf(r.releasedAt)}. ${r.locked ? 'Answers are <strong>closed</strong>; guests cannot amend this round.' : 'Guests can file and amend answers.'}${r.number === A.rounds.length ? ' Closing answers on this last round also closes the main questions: the case is closed.' : ''}</p>
       <div class="row">
         <button class="small ${r.locked ? '' : 'ghost'}" data-act="lock" data-rid="${r.id}">${r.locked ? 'Reopen answers' : 'Close answers'}</button>
         <button class="small danger" data-act="unrelease" data-rid="${r.id}">Re-seal round</button>
       </div>`
    : `<p>${r.releaseAt ? `Opens by itself at <strong>${timeOf(r.releaseAt)}</strong> (in <span data-until="${r.releaseAt}"></span>).` : 'Sealed. Guests see it as locked.'}</p>
       <div class="row"><button data-act="release" data-rid="${r.id}">Release Round ${roman(r.number)} now</button></div>`;

  const sched = box.querySelector('.r-schedule');
  if (sched.dataset.dirty !== '1') sched.elements.at.value = r.releaseAt ? toLocalInput(r.releaseAt) : '';
  fill(box.querySelector('.r-meta'), r);

  for (const t of r.tiles) {
    const f = box.querySelector(`form[data-tid="${t.id}"]`);
    fill(f, t);
    f.querySelector('.t-type').textContent = t.media ? (t.media.type === 'video' ? 'Video' : t.media.type === 'gallery' ? `Gallery of ${t.media.items.length} images` : 'Image') : 'Text only';
    f.querySelector('.t-del').classList.toggle('hidden', !t.media);
    const pv = f.querySelector('.preview');
    const url = t.media ? (t.media.items || [t.media]).map((m) => m.url).join(' ') : '';
    if (pv.dataset.url !== url) {
      pv.dataset.url = url;
      pv.innerHTML = mediaHtml(t.media, t.title);
    }
  }

  box.querySelector('.r-questions').innerHTML = r.questions.length
    ? r.questions
        .map(
          (q, i) => `
          <div class="qa-item">
            <div class="spread"><span>${q.main ? '★ ' : ''}${i + 1}. ${esc(q.prompt)}</span><span class="pts">${q.main ? 'Main · ' : ''}${q.points} pts${q.anyAnswer ? ' for any answer' : ''}${q.penalty ? ` · −${q.penalty} per wrong pick` : ''}${q.extra ? ` · +${q.extra} if you love it` : ''}</span></div>
            ${q.type === 'choice' || q.type === 'multi' ? `<div class="small muted">${q.type === 'multi' ? `Pick up to ${q.max} of` : 'Choices'}: ${q.options.map(esc).join(' · ')}</div>` : ''}
            ${q.type === 'match' ? `<div class="small muted">A motive for each pick in: ${esc((A.rounds.flatMap((x) => x.questions).find((x) => x.id === q.source) || {}).prompt || '(missing question)')}</div>` : ''}
            <div class="answers-line">${q.anyAnswer ? 'Any answer scores. ' + (q.extra ? 'Tap ♥ on an answer you love in the Answers table.' : '') : q.answers.length ? `Accepted: ${q.answers.map(esc).join(' · ')}` : '⚠ Unsettled: no accepted answer yet, so nobody scores. Edit to settle it.'}</div>
            <div class="row" style="margin-top:6px">
              <button class="small ghost" data-act="q-edit" data-rid="${r.id}" data-qid="${q.id}">Edit</button>
              <button class="small danger" data-act="q-del" data-rid="${r.id}" data-qid="${q.id}">Delete</button>
            </div>
          </div>`
        )
        .join('')
    : '<div class="empty">No questions yet.</div>';
}

// ---------------------------------------------------------------- standings, answers, photos

function renderStandings() {
  const s = A.settings;
  if (document.activeElement !== $('lb-after')) $('lb-after').value = String(s.leaderboardAfterRound);
  if (document.activeElement !== $('lb-closed')) $('lb-closed').value = s.scoreClosedOnly ? '1' : '0';
  $('lb-note').textContent =
    (A.leaderboardVisible ? 'Guests can see the standings now.' : 'Guests cannot see the standings yet.') +
    ' Highest score wins; a tie goes to the earliest "last correct" time.' + (s.scoreClosedOnly
      ? ' Points only count once you close a round.'
      : ' Points update as soon as an answer is filed, so a guest could try answers and watch their score; close a round, or switch to "closed rounds only", to stop that.');

  $('board').innerHTML = A.leaderboard.length
    ? A.leaderboard
        .map(
          (p, i) => `
          <tr>
            <td class="rank">${i + 1}</td><td>${esc(p.name)}</td><td class="num">${p.score}</td><td class="num nowrap">${p.correctAt ? stampOf(p.correctAt) : '—'}</td><td class="num">${p.filed}</td>
            <td style="text-align:right"><button class="small danger" data-act="player-del" data-pid="${p.id}" data-name="${esc(p.name)}">Remove</button></td>
          </tr>`
        )
        .join('')
    : '<tr><td colspan="6" class="empty">No detectives have joined yet.</td></tr>';
}

// Multi answers are stored as a JSON list, match answers as JSON {suspect: motive}.
function showValue(q, v) {
  if (!v) return '';
  try {
    if (q.type === 'multi') return JSON.parse(v).join(', ');
    if (q.type === 'match') return Object.entries(JSON.parse(v)).map(([k, m]) => `${k}: ${m}`).join('; ');
  } catch {}
  return v;
}

function renderGrid() {
  const cols = A.rounds.filter((r) => r.released).flatMap((r) => r.questions.map((q, i) => ({ r, q, i })));
  if (!cols.length || !A.players.length) {
    $('grid').innerHTML = `<tr><td class="empty">${!cols.length ? 'Release a round to see answers here.' : 'No detectives yet.'}</td></tr>`;
    return;
  }
  const head = `<thead><tr><th>Detective</th>${cols
    .map(({ r, q, i }) => `<th title="${esc(q.prompt)}&#10;Accepted: ${esc(q.answers.join(' / ') || 'not settled')}">${roman(r.number)}.${i + 1}</th>`)
    .join('')}</tr></thead>`;
  const body = A.players
    .map((p) => {
      const cells = cols
        .map(({ q }) => {
          const c = A.grid[p.id]?.[q.id] || { value: '', auto: false, override: null };
          const verdict = c.override ?? c.auto;
          const cls = !c.value && c.override === null ? 'none' : verdict ? 'ok' : 'bad';
          const shown = showValue(q, c.value);
          const pts = q.type === 'multi' || q.type === 'match' || q.extra ? ` · ${c.earned ?? 0}/${c.max ?? 0} pts` : '';
          const love = q.extra && c.value
            ? `<button type="button" class="love ${c.love ? 'on' : ''}" data-love="${c.love ? 1 : 0}" data-pid="${p.id}" data-qid="${q.id}" title="${c.love ? 'Loved: +' + q.extra + ' pts. Tap to take back.' : 'Love this answer: +' + q.extra + ' pts'}">♥</button>`
            : '';
          return `<td class="cell ${cls} ${c.override !== null ? 'ovr' : ''}" data-pid="${p.id}" data-qid="${q.id}" title="${esc(shown)}${pts}${c.at ? ` · submitted ${stampOf(c.at)}` : ''}">${esc(shown) || '—'}${pts && c.value ? `<br><span class="small">${c.earned ?? 0}/${c.max ?? 0}</span>` : ''}${love}</td>`;
        })
        .join('');
      return `<tr><td>${esc(p.name)}</td>${cells}</tr>`;
    })
    .join('');
  $('grid').innerHTML = head + `<tbody>${body}</tbody>`;
}

function renderPhotos() {
  if ($('photos').contains(document.activeElement)) return; // don't clobber a caption being typed
  $('photos').innerHTML = A.photos.length
    ? A.photos
        .map(
          (p) => `
          <figure class="photo">
            <img src="${esc(p.url)}" alt="${esc(p.caption)}" loading="lazy" data-url="${esc(p.url)}" data-cap="${esc(p.caption)}">
            <input class="cap-edit" data-act="photo-cap" data-id="${p.id}" maxlength="140" value="${esc(p.caption)}" placeholder="Caption">
            <button class="small danger" style="margin-top:6px;width:100%" data-act="photo-del" data-id="${p.id}">Remove</button>
          </figure>`
        )
        .join('')
    : '<div class="empty" style="grid-column:1/-1">No photographs yet.</div>';
}

// ---------------------------------------------------------------- actions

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
  const heart = e.target.closest('button.love[data-pid]');
  if (heart) {
    const value = heart.dataset.love !== '1';
    return act(() => adminApi('/loves', { method: 'POST', body: { playerId: heart.dataset.pid, questionId: heart.dataset.qid, value } }), value ? 'Loved' : 'Love taken back');
  }
  const cell = e.target.closest('td.cell[data-pid]');
  if (cell) {
    const c = A.grid[cell.dataset.pid]?.[cell.dataset.qid];
    const next = c?.override === null ? true : c?.override === true ? false : null;
    return act(() => adminApi('/overrides', { method: 'POST', body: { playerId: cell.dataset.pid, questionId: cell.dataset.qid, value: next } }));
  }

  const img = e.target.closest('#photos img[data-url]');
  if (img) {
    e.stopPropagation();
    return openLightbox(img.dataset.url, img.dataset.cap);
  }

  const b = e.target.closest('button[data-act]');
  if (!b) return;
  const rid = b.dataset.rid || b.closest('[data-rid]')?.dataset.rid;
  const r = rid && roundById(rid);
  switch (b.dataset.act) {
    case 'release':
      return act(() => adminApi(`/rounds/${rid}`, { method: 'PUT', body: { released: true } }), `Round ${roman(r.number)} released`);
    case 'unrelease':
      if (confirm(`Re-seal Round ${roman(r.number)}? Guests lose sight of its exhibits and its points stop counting until you release it again. Their answers are kept.`)) {
        act(() => adminApi(`/rounds/${rid}`, { method: 'PUT', body: { released: false } }), 'Round re-sealed');
      }
      return;
    case 'lock':
      return act(() => adminApi(`/rounds/${rid}`, { method: 'PUT', body: { locked: !r.locked } }), r.locked ? 'Answers reopened' : 'Answers closed');
    case 'unschedule': {
      const f = b.closest('form');
      f.dataset.dirty = '';
      return act(() => adminApi(`/rounds/${rid}`, { method: 'PUT', body: { releaseAt: null } }), 'Timer cleared');
    }
    case 'media-del': {
      const f = b.closest('form');
      if (confirm('Remove the image / video from this exhibit?')) act(() => adminApi(`/rounds/${rid}/tiles/${f.dataset.tid}/media`, { method: 'DELETE' }), 'Media removed');
      return;
    }
    case 'q-new':
      return openQuestion(rid, null);
    case 'q-edit':
      return openQuestion(rid, r.questions.find((q) => q.id === b.dataset.qid));
    case 'q-del':
      if (confirm('Delete this question? Answers already filed for it are discarded from scoring.')) {
        act(() => adminApi(`/rounds/${rid}/questions/${b.dataset.qid}`, { method: 'DELETE' }), 'Question deleted');
      }
      return;
    case 'player-del':
      if (confirm(`Remove ${b.dataset.name}? Their answers are deleted.`)) act(() => adminApi(`/players/${b.dataset.pid}`, { method: 'DELETE' }), 'Detective removed');
      return;
    case 'photo-del':
      if (confirm('Remove this photo for everyone?')) act(() => adminApi(`/photos/${b.dataset.id}`, { method: 'DELETE' }), 'Photo removed');
      return;
  }
});

// Mark forms dirty while being edited, so live refreshes do not overwrite them.
document.addEventListener('input', (e) => {
  const f = e.target.closest('form[data-kind], #case-form');
  if (f && e.target.type !== 'file') f.dataset.dirty = '1';
});

// Shrinks big photos and checks every file against the server's upload limit before sending.
async function prepareUploads(files, maxSide) {
  const out = [];
  for (const f of files) out.push(f.type.startsWith('image/') ? await shrinkImage(f, maxSide) : f);
  const limit = (A && A.uploadLimit) || Infinity;
  const big = out.find((f) => f.size > limit);
  if (big) {
    const mb = (n) => (n / 1048576).toFixed(1);
    throw new Error(`${big.name} is ${mb(big.size)} MB; the limit here is ${mb(limit)} MB. Compress it first.`);
  }
  return out;
}

document.addEventListener('change', async (e) => {
  if (e.target.matches('input[data-act="photo-cap"]')) {
    return act(() => adminApi(`/photos/${e.target.dataset.id}`, { method: 'PUT', body: { caption: e.target.value } }), 'Caption saved');
  }
  if (e.target.matches('input[type="file"][data-act="media"]')) {
    const input = e.target;
    const f = input.closest('form');
    const files = [...input.files];
    const file = files[0];
    if (!file) return;
    const bar = f.querySelector('.progress');
    const msg = f.querySelector('.t-msg');
    bar.classList.remove('hidden');
    msg.className = 'feedback small t-msg';
    msg.textContent = files.length > 1 ? `Uploading ${files.length} images as a gallery…` : `Uploading ${file.name}…`;
    try {
      // One file per request (hosts like Netlify cap a request at a few MB): the first replaces the
      // exhibit's media, the rest are added to its gallery.
      const ready = await prepareUploads(files, 2400);
      for (let i = 0; i < ready.length; i++) {
        const fd = new FormData();
        fd.append('file', ready[i]);
        const url = `/api/admin/rounds/${f.dataset.rid}/tiles/${f.dataset.tid}/media${i ? '?append=1' : ''}`;
        await uploadWithProgress(url, fd, pinHeader(), (p) => {
          bar.firstElementChild.style.width = `${Math.round(((i + p) / ready.length) * 100)}%`;
        });
      }
      msg.textContent = 'Uploaded.';
      msg.classList.add('ok');
      await refresh();
    } catch (err) {
      msg.textContent = err.message;
      msg.classList.add('bad');
    } finally {
      input.value = '';
      setTimeout(() => {
        bar.classList.add('hidden');
        bar.firstElementChild.style.width = '0';
      }, 800);
    }
    return;
  }
  if (e.target.id === 'lb-after') act(() => adminApi('/settings', { method: 'PUT', body: { leaderboardAfterRound: Number(e.target.value) } }), 'Saved');
  if (e.target.id === 'lb-closed') act(() => adminApi('/settings', { method: 'PUT', body: { scoreClosedOnly: e.target.value === '1' } }), 'Saved');
});

document.addEventListener('submit', async (e) => {
  const f = e.target;
  if (f.id === 'login') return;
  e.preventDefault();
  const kind = f.dataset.kind;
  const rid = f.dataset.rid;
  const done = () => { f.dataset.dirty = ''; };

  if (kind === 'schedule') {
    const v = f.elements.at.value;
    const ms = v ? new Date(v).getTime() : NaN;
    if (!Number.isFinite(ms)) return toast('Pick a date and time first.');
    if (ms <= serverNow()) return toast('That time has already passed. Use "Release now" instead.');
    return act(async () => { await adminApi(`/rounds/${rid}`, { method: 'PUT', body: { releaseAt: ms } }); done(); }, `Opens at ${timeOf(ms)}`);
  }
  if (kind === 'meta') {
    return act(async () => {
      await adminApi(`/rounds/${rid}`, { method: 'PUT', body: { title: f.elements.title.value, tagline: f.elements.tagline.value, questionsTitle: f.elements.questionsTitle.value } });
      done();
    }, 'Saved');
  }
  if (kind === 'tile') {
    return act(async () => {
      await adminApi(`/rounds/${rid}/tiles/${f.dataset.tid}`, { method: 'PUT', body: { label: f.elements.label.value, title: f.elements.title.value, text: f.elements.text.value } });
      done();
    }, 'Exhibit saved');
  }
  if (f.id === 'case-form') {
    return act(async () => {
      await adminApi('/case', { method: 'PUT', body: Object.fromEntries(new FormData(f)) });
      done();
    }, 'Case file saved');
  }
  if (f.id === 'announce-form') {
    const text = $('announce-text').value;
    return act(async () => {
      await adminApi('/announce', { method: 'POST', body: { text } });
      $('announce-text').value = '';
    }, 'Sent to every phone');
  }
  if (f.id === 'q-form') return saveQuestion();
  if (f.id === 'photo-form') {
    const files = [...$('photo-file').files];
    if (!files.length) return;
    const bar = $('photo-progress');
    const msg = $('photo-msg');
    bar.classList.remove('hidden');
    msg.className = 'feedback small';
    msg.textContent = `Uploading ${files.length} photo${files.length > 1 ? 's' : ''}…`;
    $('photo-btn').disabled = true;
    try {
      const ready = await prepareUploads(files, 1800);
      for (let i = 0; i < ready.length; i++) {
        const fd = new FormData();
        fd.append('caption', $('photo-caption').value);
        fd.append('photo', ready[i]);
        await uploadWithProgress('/api/admin/photos', fd, pinHeader(), (p) => {
          bar.firstElementChild.style.width = `${Math.round(((i + p) / ready.length) * 100)}%`;
        });
      }
      f.reset();
      msg.textContent = 'Uploaded.';
      msg.classList.add('ok');
      await refresh();
    } catch (err) {
      msg.textContent = err.message;
      msg.classList.add('bad');
    } finally {
      $('photo-btn').disabled = false;
      setTimeout(() => {
        bar.classList.add('hidden');
        bar.firstElementChild.style.width = '0';
      }, 800);
    }
  }
});

// ---------------------------------------------------------------- question editor

function openQuestion(rid, q) {
  editing = { rid, qid: q ? q.id : null };
  $('q-modal-title').textContent = q ? 'Edit Question' : `New Question · Round ${roman(roundById(rid).number)}`;
  $('q-prompt').value = q?.prompt || '';
  $('q-type').value = q?.type || 'text';
  $('q-options').value = q ? q.options.join('\n') : '';
  $('q-answers').value = q ? q.answers.join('\n') : '';
  $('q-points').value = q?.points ?? 10;
  $('q-main').checked = !!q?.main;
  $('q-max').value = q?.max ?? 10;
  $('q-any').checked = !!q?.anyAnswer;
  $('q-penalty').value = q ? q.penalty || 0 : 10;
  $('q-extra').value = q?.extra ?? 0;
  const multis = A.rounds.flatMap((r) => r.questions.filter((x) => x.type === 'multi').map((x) => ({ r, x })));
  $('q-source').innerHTML = multis.length
    ? multis.map(({ r, x }) => `<option value="${x.id}">Round ${roman(r.number)}: ${esc(x.prompt.slice(0, 60))}</option>`).join('')
    : '<option value="">(add a "pick several" question first)</option>';
  if (q?.source) $('q-source').value = q.source;
  $('q-error').textContent = '';
  syncQuestionType();
  $('q-modal').classList.add('open');
}

function syncQuestionType() {
  const t = $('q-type').value;
  $('q-options-wrap').classList.toggle('hidden', t !== 'choice' && t !== 'multi');
  $('q-max-wrap').classList.toggle('hidden', t !== 'multi');
  $('q-source-wrap').classList.toggle('hidden', t !== 'match');
  $('q-hint').textContent = {
    choice: 'Accepted answers must match a choice exactly.',
    multi: 'Accepted answers: the right picks, one per line, matching the choices. Points are per right pick, and each wrong pick takes off the points set below (the score can go below zero).',
    match: 'Accepted answers: one line per suspect, "Suspect: keyword / another keyword". A motive counts if it contains any keyword. Points are per right motive. You can also accept or reject a whole answer in the Answers table.',
  }[t] || 'Case, spaces and punctuation are ignored, and answers of five or more letters forgive one typo. You can also rule on any answer yourself in the Answers table.';
}
$('q-type').addEventListener('change', syncQuestionType);
$('q-cancel').addEventListener('click', () => $('q-modal').classList.remove('open'));

async function saveQuestion() {
  const body = {
    prompt: $('q-prompt').value,
    type: $('q-type').value,
    options: $('q-options').value,
    answers: $('q-answers').value,
    points: $('q-points').value,
    main: $('q-main').checked,
    max: $('q-max').value,
    source: $('q-source').value,
    anyAnswer: $('q-any').checked,
    extra: $('q-extra').value,
    penalty: $('q-penalty').value,
  };
  try {
    const { rid, qid } = editing;
    if (qid) await adminApi(`/rounds/${rid}/questions/${qid}`, { method: 'PUT', body });
    else await adminApi(`/rounds/${rid}/questions`, { method: 'POST', body });
    $('q-modal').classList.remove('open');
    toast('Question saved');
    refresh();
  } catch (err) {
    $('q-error').textContent = err.message;
  }
}

// ---------------------------------------------------------------- start

$('login').addEventListener('submit', (e) => {
  e.preventDefault();
  pin = $('pin').value.trim();
  sessionStorage.setItem('gp-admin-pin', pin);
  $('login-error').textContent = '';
  refresh();
});

function tick() {
  document.querySelectorAll('[data-until]').forEach((el) => {
    el.textContent = countdown(Number(el.dataset.until) - serverNow());
  });
}
setInterval(tick, 1000);

subscribe(refresh);
