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
export function inviteLink(roomId) {
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('room', roomId);
  return url.toString();
}

export function setRoomInUrl(roomId) {
  const url = new URL(window.location.href);
  if (roomId) url.searchParams.set('room', roomId);
  else url.searchParams.delete('room');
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

const NAME_KEY = 'geams.displayName';
export function loadName() {
  try {
    return localStorage.getItem(NAME_KEY) || '';
  } catch {
    return '';
  }
}
export function saveName(name) {
  try {
    localStorage.setItem(NAME_KEY, name);
  } catch {
    /* yoksay */
  }
}
