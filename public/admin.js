// The host's desk: announcements, releasing and re-sealing rounds, and adding photos.
// (Exhibits, questions, the case file and guests are no longer edited here.)

let pin = sessionStorage.getItem('gp-admin-pin') || '';
let A = null; // latest admin state

const pinHeader = () => ({ 'x-admin-pin': pin });
const adminApi = (path, opts = {}) => api('/api/admin' + path, { ...opts, headers: pinHeader() });
const roundById = (id) => A.rounds.find((r) => r.id === id);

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
  $('login').classList.add('hidden');
  $('desk').classList.remove('hidden');
  render();
}

function render() {
  $('a-title').textContent = A.caseInfo.title;
  $('guest-url').textContent = location.origin;
  $('feed').innerHTML = A.announcements.length
    ? A.announcements.map((a) => `<li><time>${timeOf(a.at)}</time>${esc(a.text)}</li>`).join('')
    : '<li class="empty">Nothing on the wire yet.</li>';
  $('rounds').innerHTML = A.rounds.map(roundCard).join('');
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
    </div>`;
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
  const img = e.target.closest('#photos img[data-url]');
  if (img) {
    e.stopPropagation();
    return openLightbox(img.dataset.url, img.dataset.cap);
  }
  const b = e.target.closest('button[data-act]');
  if (!b) return;
  const rid = b.dataset.rid;
  const r = roundById(rid);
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

// ---------------------------------------------------------------- start

$('login').addEventListener('submit', (e) => {
  e.preventDefault();
  pin = $('pin').value.trim();
  sessionStorage.setItem('gp-admin-pin', pin);
  $('login-error').textContent = '';
  refresh();
});

subscribe(refresh);
