const AVATAR_COLORS = ['#1a73e8', '#e8710a', '#188038', '#d93025', '#9334e6', '#c5221f', '#129eaf', '#b06000', '#3949ab', '#00897b'];

export function colorFor(seed = '') {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}

export function initials(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  const first = parts[0][0];
  const last = parts.length > 1 ? parts[parts.length - 1][0] : '';
  return (first + last).toLocaleUpperCase('tr-TR');
}

export function formatTime(ts) {
  return new Date(ts).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
}

export function cx(...cls) {
  return cls.filter(Boolean).join(' ');
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    ta.remove();
    return ok;
  }
}

/** Oda parametresiyle tam davet linki. */
export function inviteLink(roomId, { audioOnly = false } = {}) {
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('room', roomId);
  if (audioOnly) url.searchParams.set('mode', 'audio');
  return url.toString();
}

export function readModeFromUrl() {
  return new URLSearchParams(window.location.search).get('mode') === 'audio';
}

/** 258 → "04 dk 18 sn" */
export function formatDuration(sec) {
  sec = Math.max(0, Math.round(sec));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const p = (n) => String(n).padStart(2, '0');
  return h ? `${h} sa ${p(m)} dk ${p(s)} sn` : `${p(m)} dk ${p(s)} sn`;
}

export function formatDate(ts, opts = { day: 'numeric', month: 'long', year: 'numeric' }) {
  return new Date(ts).toLocaleDateString('tr-TR', opts);
}

export function dayLabel(ts) {
  const d = new Date(ts);
  const today = new Date();
  const start = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((start(d) - start(today)) / 86400000);
  if (diff === 0) return 'Bugün';
  if (diff === 1) return 'Yarın';
  if (diff === -1) return 'Dün';
  return d.toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' });
}

export function downloadFile(filename, content, type = 'text/plain') {
  const blob = new Blob([content], { type: `${type};charset=utf-8` });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function setRoomInUrl(roomId, { audioOnly = false } = {}) {
  const url = new URL(window.location.href);
  if (roomId) url.searchParams.set('room', roomId);
  else url.searchParams.delete('room');
  if (roomId && audioOnly) url.searchParams.set('mode', 'audio');
  else url.searchParams.delete('mode');
  window.history.replaceState(null, '', url.toString());
}

export function readRoomFromUrl() {
  return new URLSearchParams(window.location.search).get('room') || '';
}

/** Kullanıcının yapıştırdığı tam linkten veya koddan oda kimliğini çıkarır. */
export function parseRoomInput(input) {
  const v = String(input || '').trim();
  if (!v) return '';
  try {
    const u = new URL(v);
    const r = u.searchParams.get('room');
    if (r) return r;
  } catch {
    /* düz kod */
  }
  return v;
}

