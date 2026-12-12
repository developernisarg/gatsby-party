// Shared helpers for the guest page and the Inspector's desk.

const $ = (id) => document.getElementById(id);

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
const roman = (n) => ROMAN[n] || String(n);

function timeOf(ms) {
  return new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

// With seconds: answer timestamps decide who solved the case first.
function stampOf(ms) {
  return new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' });
}

function countdown(ms) {
  if (ms <= 0) return 'any moment';
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}:${sec}`;
}

// Plain text -> paragraphs. A line starting with "# " becomes a small heading.
// **bold** and *italic* inside case text.
function inline(line) {
  return esc(line).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\*(.+?)\*/g, '<i>$1</i>');
}

function richText(text) {
  return String(text || '')
    .split(/\n\s*\n|\n(?=# )/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => {
      const lines = block.split('\n');
      let html = '';
      if (lines[0].startsWith('# ')) html += `<h3>${inline(lines.shift().slice(2))}</h3>`;
      if (lines.length) html += `<p>${lines.map(inline).join('<br>')}</p>`;
      return html;
    })
    .join('');
}

let toastTimer;
function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 4000);
}

async function api(path, { method = 'GET', body, headers = {} } = {}) {
  const opts = { method, headers: { ...headers } };
  if (body instanceof FormData) opts.body = body;
  else if (body !== undefined) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  // "Busy" means nothing was saved (many guests saved at the same moment): try again a few times.
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(path, opts);
    const data = await res.json().catch(() => ({}));
    if (res.ok) return data;
    if (res.status === 503 && data.busy && attempt < 3) {
      await new Promise((r) => setTimeout(r, 500 + Math.random() * 1500));
      continue;
    }
    throw Object.assign(new Error(data.error || `Request failed (${res.status})`), { status: res.status });
  }
}

// Upload with a progress callback (fetch cannot report upload progress).
function uploadWithProgress(path, formData, headers, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', path);
    for (const [k, v] of Object.entries(headers || {})) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress && onProgress(e.loaded / e.total);
    xhr.onload = () => {
      let data = {};
      try { data = JSON.parse(xhr.responseText); } catch {}
      if (xhr.status >= 200 && xhr.status < 300) resolve(data);
      else reject(new Error(data.error || `Upload failed (${xhr.status})`));
    };
    xhr.onerror = () => reject(new Error('Upload failed. Check the connection.'));
    xhr.send(formData);
  });
}

// Calls onChange whenever the server reports a new version: asks every few seconds (a tiny request),
// pauses while the page is hidden (phone locked, another app) and asks at once when it comes back.
function subscribe(onChange, everyMs = 3000) {
  let last = null;
  let timer = null;
  async function check() {
    clearTimeout(timer);
    try {
      // Plain request (no "no-store"): the server marks the answer "no-cache", so the phone always asks
      // again, and the site's CDN can answer for everyone for 2 seconds.
      const r = await fetch('/api/version');
      const { version } = await r.json();
      if (version !== last) {
        last = version;
        onChange();
      }
    } catch {}
    if (!document.hidden) timer = setTimeout(check, everyMs);
  }
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) check();
  });
  check();
}

function openLightbox(url, caption) {
  const lb = $('lightbox');
  lb.querySelector('img').src = url;
  lb.querySelector('.cap').textContent = caption || '';
  lb.classList.add('open');
}
document.addEventListener('click', (e) => {
  const lb = $('lightbox');
  if (lb && lb.classList.contains('open') && lb.contains(e.target)) lb.classList.remove('open');
});

// Shrink big phone photos before upload (GIFs untouched).
async function shrinkImage(file, maxSide = 1800) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
    if (scale === 1 && file.size < 3e6) return file;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.85));
    return blob ? new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : file;
  } catch {
    return file;
  }
}

function mediaHtml(media, alt) {
  if (!media) return '';
  if (media.type === 'gallery') {
    const n = media.items.length;
    return media.items.map((m, i) => `<figure class="g-item">${mediaHtml(m, `${alt || ''} (${i + 1} of ${n})`)}<figcaption>${i + 1} / ${n}</figcaption></figure>`).join('');
  }
  if (media.type === 'video') return `<video src="${esc(media.url)}" controls playsinline preload="metadata"></video>`;
  return `<img src="${esc(media.url)}" alt="${esc(alt || '')}" data-zoom="${esc(media.url)}">`;
}
