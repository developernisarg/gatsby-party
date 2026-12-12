// The host's desk: announcements (send, reword, remove, clear), releasing and re-sealing rounds, each round's countdown,
// the leaderboard (release / update / hide, and ruling on answers), and adding photos.
// (Exhibits, questions, the case file and guests are no longer edited here.)

let pin = sessionStorage.getItem('gp-admin-pin') || '';
let A = null; // latest admin state
let editingAnn = null; // id of the wire message being reworded
let clockOffset = 0; // server clock minus this computer's
const openDetectives = new Set(); // whose answers are unfolded in the standings
const serverNow = () => Date.now() + clockOffset;

const pinHeader = () => ({ 'x-admin-pin': pin });
const adminApi = (path, opts = {}) => api('/api/admin' + path, { ...opts, headers: pinHeader() });
const roundById = (id) => A.rounds.find((r) => r.id === id);

async function refresh() {
  if (!pin) return;
  try {
    A = await adminApi('/state');
    clockOffset = A.serverNow - Date.now();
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
  $('login').classList.add('hidden');
  $('desk').classList.remove('hidden');
  render();
}

function render() {
  $('a-title').textContent = A.caseInfo.title;
  $('guest-url').textContent = location.origin;
  if (editingAnn && !A.announcements.some((a) => a.id === editingAnn)) editingAnn = null;
  // A live update must not wipe a message the host is in the middle of rewording.
  if (!(editingAnn && $('ann-edit-text'))) {
    $('feed').innerHTML = A.announcements.length
      ? A.announcements.map(feedItem).join('')
      : '<li class="empty">Nothing on the wire yet.</li>';
  }
  $('ann-clear').classList.toggle('hidden', !A.announcements.length);
  $('rounds').innerHTML = A.rounds.map(roundCard).join('');
  tickTimers();
  renderBoard();
  $('photos').innerHTML = A.photos.length
    ? A.photos
        .map(
          (p) => `
          <figure class="photo">
            <img src="${esc(p.url)}" alt="${esc(p.caption)}" loading="lazy" data-url="${esc(p.url)}" data-cap="${esc(p.caption)}">
            ${p.caption ? `<div class="cap">${esc(p.caption)}</div>` : ''}
          </figure>`
        )
        .join('')
    : '<div class="empty" style="grid-column:1/-1">No photographs yet.</div>';
}

function feedItem(a) {
  if (a.id === editingAnn) {
    return `
      <li class="editing">
        <form id="ann-edit-form" class="row" data-aid="${a.id}">
          <input id="ann-edit-text" class="grow" maxlength="300" value="${esc(a.text)}" required>
          <button type="submit" class="small">Save</button>
          <button type="button" class="small ghost" data-act="ann-cancel">Cancel</button>
        </form>
      </li>`;
  }
  return `
    <li>
      <span class="ann-acts">
        <button class="small ghost" data-act="ann-edit" data-aid="${a.id}">Edit</button>
        <button class="small danger" data-act="ann-delete" data-aid="${a.id}">Delete</button>
      </span>
      <time>${timeOf(a.at)}</time>${esc(a.text)}
    </li>`;
}

// ---------------------------------------------------------------- leaderboard

function renderBoard() {
  const b = A.board;
  $('board-status').textContent = b ? `Guests see it · as of ${timeOf(b.at)}` : 'Hidden from guests';
  $('board-status').className = `pill ${b ? 'on' : 'off'}`;
  $('board-actions').innerHTML = b
    ? `<button data-act="board-update">Update guests' copy</button><button class="small danger" data-act="board-hide">Hide from guests</button>`
    : `<button data-act="board-release">Release to guests</button>`;
  const rows = A.standings || [];
  $('standings').innerHTML = rows.length
    ? rows.map((row, i) => `
        <details class="standing" data-pid="${row.id}" ${openDetectives.has(row.id) ? 'open' : ''}>
          <summary><span class="rank">${i + 1}</span><span class="who">${esc(row.name)}</span><span class="pts">${row.score} pts</span></summary>
          <div class="review">${reviewOf(row.id)}</div>
        </details>`).join('')
    : '<div class="empty">No detectives yet.</div>';
}

const mark = (ok) => `<span class="verdict ${ok ? 'ok' : 'no'}">${ok ? '✓' : '✗'}</span>`;

function rulingButtons(pid, qid, override, who) {
  const w = who ? ` data-who="${esc(who)}"` : '';
  const b = (val, label, on) => `<button type="button" class="small ${on ? '' : 'ghost'}" data-act="ruling" data-pid="${pid}" data-qid="${qid}" data-val="${val}"${w}>${label}</button>`;
  return `<span class="rulings">${b('true', 'Right', override === true)}${b('false', 'Wrong', override === false)}${override === null ? '' : b('null', 'Auto', false)}</span>`;
}

// One detective's answers to every opened round, how each was judged, and the host's rulings.
function reviewOf(pid) {
  const out = [];
  for (const r of A.rounds.filter((x) => x.released)) {
    for (const q of r.questions) {
      const g = A.grid[pid]?.[q.id];
      if (!g) continue;
      const head = `<div class="rq"><span class="muted small">Round ${roman(r.number)}</span> ${esc(q.prompt.length > 70 ? q.prompt.slice(0, 68) + '…' : q.prompt)}
        <span class="rpts">${q.points ? `${g.earned} / ${g.max} pts` : 'not scored'}</span></div>`;
      let body;
      if (!g.value) body = '<div class="muted small">No answer.</div>';
      else if (g.motives) {
        body = g.motives.map((m) => `
          <div class="ra">${mark(m.right)} <b>${esc(m.who)}</b>: ${esc(m.text)}${m.override !== null ? ' <span class="muted small">(your ruling)</span>' : ''}
            ${rulingButtons(pid, q.id, m.override, m.who)}</div>`).join('') || '<div class="muted small">No motives written.</div>';
        if (q.extra) {
          body += `<div class="ra"><button type="button" class="small ${g.love ? '' : 'ghost'}" data-act="love" data-pid="${pid}" data-qid="${q.id}" data-val="${!g.love}">♥ ${g.love ? 'Loved' : 'Love'} (+${q.extra} pts)</button></div>`;
        }
      } else if (g.picks) {
        body = `<div class="ra">${g.picks.map((x) => `${mark(x.right)} ${esc(x.pick)}`).join(' &nbsp; ')}</div>`;
      } else {
        const known = q.answers && q.answers.length;
        const ok = g.override === null ? g.auto : g.override;
        body = `<div class="ra">${known && q.points ? mark(ok) : ''} ${esc(g.value)}${g.override !== null ? ' <span class="muted small">(your ruling)</span>' : ''}
          ${known && q.points && q.type === 'text' ? rulingButtons(pid, q.id, g.override) : ''}</div>`;
      }
      out.push(`<div class="rqa">${head}${body}</div>`);
    }
  }
  return out.join('') || '<div class="muted small">No rounds open yet.</div>';
}

function roundCard(r) {
  const status = r.released ? 'Open' : r.releaseAt ? `Sealed · opens by itself at ${timeOf(r.releaseAt)}` : 'Sealed';
  return `
    <div class="card">
      <div class="spread">
        <h3 style="margin:0">Round ${roman(r.number)} · ${esc(r.title)}</h3>
        <span class="pill ${r.released ? 'on' : 'off'}">${status}</span>
      </div>
      <div class="row" style="margin-top:12px">
        ${r.released
          ? `<button class="small danger" data-act="unrelease" data-rid="${r.id}">Re-seal Round ${roman(r.number)}</button>`
          : `<button data-act="release" data-rid="${r.id}">Release Round ${roman(r.number)}</button>`}
      </div>
      ${timerRow(r)}
    </div>`;
}

const minsText = (m) => `${m} min`;

// The round's countdown: guests see it at the top left. It only shows the time; at zero nothing closes.
function timerRow(r) {
  const mins = r.timerMins || 15;
  const id = `data-rid="${r.id}"`;
  const length = `<button class="small ghost" data-act="t-length" ${id}>Length: ${minsText(mins)} ✎</button>`;
  if (!r.released) {
    return `<div class="timer-row"><span class="muted small">Countdown starts when you release it.</span>${length}</div>`;
  }
  if (!r.endsAt) {
    return `<div class="timer-row"><span class="muted small">No countdown running.</span>
      <button class="small" data-act="t-start" ${id}>Start ${minsText(mins)} countdown</button>${length}</div>`;
  }
  const add = (m) => `<button class="small ghost" data-act="t-add" data-mins="${m}" ${id}>${m > 0 ? '+' : '−'}${Math.abs(m)} min</button>`;
  return `
    <div class="timer-row">
      <span class="timer-left" data-ends="${r.endsAt}"></span>
      <span class="muted small" data-ends-label="${r.endsAt}"></span>
    </div>
    <div class="timer-row">
      ${add(-5)}${add(-1)}${add(1)}${add(5)}
      <button class="small ghost" data-act="t-set" ${id}>Set time left…</button>
      <button class="small ghost" data-act="t-start" ${id}>Restart (${minsText(mins)})</button>
      <button class="small danger" data-act="t-stop" ${id}>Stop</button>
      ${length}
    </div>`;
}

// Every second: the time left on each running countdown.
function tickTimers() {
  document.querySelectorAll('[data-ends]').forEach((el) => {
    const left = Number(el.dataset.ends) - serverNow();
    el.textContent = left > 0 ? `${clockText(left)} left` : "Time's up";
    el.classList.toggle('up', left <= 0);
  });
  document.querySelectorAll('[data-ends-label]').forEach((el) => {
    const at = Number(el.dataset.endsLabel);
    el.textContent = at > serverNow() ? `· guests' clocks reach zero at ${timeOf(at)}` : `· reached zero at ${timeOf(at)}`;
  });
}
setInterval(tickTimers, 1000);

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
  const img = e.target.closest('#photos img[data-url]');
  if (img) {
    e.stopPropagation();
    return openLightbox(img.dataset.url, img.dataset.cap);
  }
  const b = e.target.closest('button[data-act]');
  if (!b) return;
  if (b.dataset.act === 'board-release') {
    if (confirm('Release the leaderboard to every guest? They see each detective\'s name and total score as of now (never the answers), and a Leaderboard tab appears on their phones. It does not change by itself: use Update to refresh it.')) {
      return act(() => adminApi('/leaderboard', { method: 'POST', body: { action: 'release' } }), 'Leaderboard released');
    }
    return;
  }
  if (b.dataset.act === 'board-update') {
    if (confirm('Update the guests\' leaderboard to the scores as they are now?')) {
      return act(() => adminApi('/leaderboard', { method: 'POST', body: { action: 'update' } }), 'Guests\' leaderboard updated');
    }
    return;
  }
  if (b.dataset.act === 'board-hide') {
    if (confirm('Hide the leaderboard from guests? The tab disappears from their phones.')) {
      return act(() => adminApi('/leaderboard', { method: 'POST', body: { action: 'hide' } }), 'Leaderboard hidden');
    }
    return;
  }
  if (b.dataset.act === 'ruling') {
    const value = b.dataset.val === 'null' ? null : b.dataset.val === 'true';
    const body = { playerId: b.dataset.pid, questionId: b.dataset.qid, value };
    if (b.dataset.who) body.who = b.dataset.who;
    return act(() => adminApi('/overrides', { method: 'POST', body }), value === null ? 'Back to the automatic check' : value ? 'Marked right' : 'Marked wrong');
  }
  if (b.dataset.act === 'love') {
    return act(() => adminApi('/loves', { method: 'POST', body: { playerId: b.dataset.pid, questionId: b.dataset.qid, value: b.dataset.val === 'true' } }), b.dataset.val === 'true' ? 'Loved' : 'Love taken back');
  }
  const aid = b.dataset.aid;
  if (b.dataset.act === 'ann-edit') {
    editingAnn = aid;
    $('feed').innerHTML = A.announcements.map(feedItem).join('');
    const input = $('ann-edit-text');
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
    return;
  }
  if (b.dataset.act === 'ann-cancel') {
    editingAnn = null;
    return render();
  }
  if (b.dataset.act === 'ann-delete') {
    const a = A.announcements.find((x) => x.id === aid);
    if (a && confirm(`Take this off the wire?\n\n"${a.text}"`)) {
      return act(() => adminApi(`/announcements/${aid}`, { method: 'DELETE' }), 'Taken off the wire');
    }
    return;
  }
  if (b.dataset.act === 'ann-clear') {
    if (confirm('Clear the whole wire? Every message disappears from the guests\' phones too.')) {
      editingAnn = null;
      return act(() => adminApi('/announcements', { method: 'DELETE' }), 'Wire cleared');
    }
    return;
  }
  const rid = b.dataset.rid;
  const r = roundById(rid);
  const name = r ? `Round ${roman(r.number)}` : '';
  const putRound = (body, ok) => act(() => adminApi(`/rounds/${rid}`, { method: 'PUT', body }), ok);
  if (b.dataset.act === 't-length') {
    const v = prompt(`${name}: how many minutes should its countdown run? (Used when you release, start or restart it.)`, String(r.timerMins || 15));
    if (v === null) return;
    const m = Number(v);
    if (!(m > 0)) return toast('Please give a number of minutes.');
    if (confirm(`Set ${name}'s countdown length to ${minsText(m)}?${r.endsAt ? ' The clock running now does not change; use Restart to run it from the new length.' : ''}`)) {
      return putRound({ timerMins: m }, `${name}: countdown length ${minsText(m)}`);
    }
    return;
  }
  if (b.dataset.act === 't-start') {
    const mins = r.timerMins || 15;
    if (confirm(`${r.endsAt ? 'Restart' : 'Start'} ${name}'s countdown at ${minsText(mins)}? Every guest's clock changes at once.`)) {
      return putRound({ timer: 'start' }, `${name}: ${minsText(mins)} on the clock`);
    }
    return;
  }
  if (b.dataset.act === 't-add') {
    const m = Number(b.dataset.mins);
    if (confirm(`${m > 0 ? 'Add' : 'Take away'} ${minsText(Math.abs(m))} ${m > 0 ? 'to' : 'from'} ${name}'s countdown?`)) {
      return putRound({ addMins: m }, `${name}: ${m > 0 ? '+' : '−'}${minsText(Math.abs(m))}`);
    }
    return;
  }
  if (b.dataset.act === 't-set') {
    const left = Math.max(0, Math.round((r.endsAt - serverNow()) / 60000));
    const v = prompt(`${name}: how many minutes should be left on the clock?`, String(left));
    if (v === null) return;
    const m = Number(v);
    if (!(m >= 0) || v.trim() === '') return toast('Please give a number of minutes.');
    if (confirm(`Set ${name}'s clock to ${minsText(m)} left?`)) {
      return putRound({ leftMins: m }, `${name}: ${minsText(m)} left`);
    }
    return;
  }
  if (b.dataset.act === 't-stop') {
    if (confirm(`Stop ${name}'s countdown? Guests' clocks disappear until you start it again.`)) {
      return putRound({ timer: 'stop' }, `${name}: countdown stopped`);
    }
    return;
  }
  if (b.dataset.act === 'release') {
    return act(() => adminApi(`/rounds/${rid}`, { method: 'PUT', body: { released: true } }), `Round ${roman(r.number)} released`);
  }
  if (b.dataset.act === 'unrelease' && confirm(`Re-seal Round ${roman(r.number)}? Guests lose sight of its exhibits until you release it again. Their answers are kept.`)) {
    return act(() => adminApi(`/rounds/${rid}`, { method: 'PUT', body: { released: false } }), 'Round re-sealed');
  }
});

// Shrinks every photo to a JPEG that fits under the server's upload limit before sending.
async function prepareUploads(files) {
  const limit = (A && A.uploadLimit) || Infinity;
  const out = [];
  for (const f of files) out.push(await shrinkImage(f, 1800, Math.min(3e6, limit)));
  const big = out.find((f) => f.size > limit);
  if (big) {
    const mb = (n) => (n / 1048576).toFixed(1);
    throw new Error(`${big.name} is ${mb(big.size)} MB; the limit here is ${mb(limit)} MB.`);
  }
  return out;
}

document.addEventListener('submit', async (e) => {
  const f = e.target;
  if (f.id === 'login') return;
  e.preventDefault();

  if (f.id === 'announce-form') {
    const text = $('announce-text').value;
    return act(async () => {
      await adminApi('/announce', { method: 'POST', body: { text } });
      $('announce-text').value = '';
    }, 'Sent to every phone');
  }

  if (f.id === 'ann-edit-form') {
    const text = $('ann-edit-text').value;
    return act(async () => {
      await adminApi(`/announcements/${f.dataset.aid}`, { method: 'PUT', body: { text } });
      editingAnn = null;
    }, 'Wire updated');
  }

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
      const ready = await prepareUploads(files);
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

// Remember which detectives are unfolded, so a live update keeps them open.
document.addEventListener('toggle', (e) => {
  const d = e.target;
  if (!(d instanceof HTMLDetailsElement) || !d.matches('.standing')) return;
  if (d.open) openDetectives.add(d.dataset.pid);
  else openDetectives.delete(d.dataset.pid);
}, true);

// ---------------------------------------------------------------- start

$('login').addEventListener('submit', (e) => {
  e.preventDefault();
  pin = $('pin').value.trim();
  sessionStorage.setItem('gp-admin-pin', pin);
  $('login-error').textContent = '';
  refresh();
});

subscribe(refresh);
