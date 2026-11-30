// localStorage destekli küçük reaktif depolar (ayarlar, takvim, geçmiş, ekip).
import { useSyncExternalStore } from 'react';

export function createStore(key, defaults) {
  let state;
  try {
    const raw = localStorage.getItem(key);
    state = raw ? JSON.parse(raw) : typeof defaults === 'function' ? defaults() : defaults;
  } catch {
    state = typeof defaults === 'function' ? defaults() : defaults;
  }
  const listeners = new Set();
  const persist = () => {
    try {
      localStorage.setItem(key, JSON.stringify(state));
    } catch {
      /* gizli sekme / kota: bellekte devam */
    }
  };
  persist();
  // Aynı tarayıcının diğer sekmelerinde yapılan değişiklikleri canlı al.
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', (e) => {
      if (e.key !== key || e.newValue == null) return;
      try {
        state = JSON.parse(e.newValue);
        listeners.forEach((l) => l());
      } catch {
        /* yoksay */
      }
    });
  }
  return {
    get: () => state,
    set(next) {
      state = typeof next === 'function' ? next(state) : next;
      persist();
      listeners.forEach((l) => l());
    },
    subscribe(l) {
      listeners.add(l);
      return () => listeners.delete(l);
    },
  };
}

export function useStore(store) {
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

// ───────────── Ayarlar ─────────────
export const ACCENTS = {
  teams: { label: 'Teams Moru', solid: '#6264A7', light: '#a7a9e8', on: '#ffffff' },
  meet: { label: 'Meet Mavisi', solid: '#1A73E8', light: '#8ab4f8', on: '#ffffff' },
  emerald: { label: 'Zümrüt Yeşili', solid: '#10B981', light: '#6ee7b7', on: '#ffffff' },
};

export const settingsStore = createStore('geams.settings.v2', () => ({
  name: (() => {
    try {
      return localStorage.getItem('geams.displayName') || '';
    } catch {
      return '';
    }
  })(),
  quality: '720', // '720' | '360'
  sounds: true,
  accent: 'teams',
  background: 'none', // 'none' | 'blur' | 'office' | 'cafe'
  micOn: true,
  camOn: true,
  devices: { audio: '', video: '', output: '' },
}));

export const updateSettings = (patch) => settingsStore.set((s) => ({ ...s, ...patch }));

export function applyAccent(key) {
  const a = ACCENTS[key] || ACCENTS.teams;
  const root = document.documentElement.style;
  root.setProperty('--color-meet-accent', a.solid);
  root.setProperty('--color-meet-blue', a.light);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#111315');
}

// ───────────── Takvim ─────────────
function at(dayOffset, h, m) {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  d.setHours(h, m, 0, 0);
  return d.getTime();
}

export const meetingsStore = createStore('geams.meetings.v1', () => [
  { id: 'seed-1', title: 'Ürün Tasarım Sunumu', start: at(0, 15, 30), duration: 45, roomId: 'urun-tasarim-sunumu' },
  { id: 'seed-2', title: 'Haftalık Sprint', start: at(1, 10, 0), duration: 30, roomId: 'haftalik-sprint' },
]);

// ───────────── Geçmiş ─────────────
export const historyStore = createStore('geams.history.v1', []);

export function addHistory(entry) {
  historyStore.set((h) => [entry, ...h].slice(0, 100));
}
export function updateHistory(id, patch) {
  historyStore.set((h) => h.map((e) => (e.id === id ? { ...e, ...patch } : e)));
}

// ───────────── Ekip (örnek kişiler) ─────────────
export const STATUS = {
  online: { label: 'Çevrimiçi', color: '#22c55e' },
  busy: { label: 'Meşgul', color: '#ef4444' },
  meeting: { label: 'Toplantıda', color: '#a855f7' },
};

export const TEAM = [
  { id: 'zeynep', name: 'Zeynep Kaya', role: 'Ürün Tasarımcısı', status: 'online' },
  { id: 'ahmet', name: 'Ahmet Yılmaz', role: 'Backend Geliştirici', status: 'busy' },
  { id: 'caner', name: 'Caner Demir', role: 'Proje Yöneticisi', status: 'meeting' },
  { id: 'elif', name: 'Elif Şahin', role: 'Frontend Geliştirici', status: 'online' },
  { id: 'burak', name: 'Burak Çelik', role: 'QA Mühendisi', status: 'meeting' },
  { id: 'selin', name: 'Selin Arslan', role: 'Pazarlama', status: 'busy' },
];

// ───────────── Ekip kanalları ─────────────
const welcome = (channelId, text, minutesAgo) => ({
  id: `seed-${channelId}`,
  authorId: 'bot',
  authorName: 'Geams',
  text,
  ts: Date.now() - minutesAgo * 60000,
  reactions: {},
});

export const channelsStore = createStore('geams.channels.v1', () => ({
  channels: [
    { id: 'genel', name: 'genel', desc: 'Duyurular ve ekip geneli sohbet', createdAt: Date.now() },
    { id: 'projeler', name: 'projeler', desc: 'Proje güncellemeleri ve teslim tarihleri', createdAt: Date.now() },
    { id: 'rastgele', name: 'rastgele', desc: 'Kahve molası sohbetleri ☕', createdAt: Date.now() },
  ],
  messages: {
    genel: [welcome('genel', "#genel kanalına hoş geldiniz! 👋 Ekip duyuruları burada paylaşılır.", 120)],
    projeler: [welcome('projeler', 'Proje güncellemelerinizi bu kanala yazın. Toplantı linklerini de paylaşabilirsiniz.', 90)],
    rastgele: [welcome('rastgele', 'İş dışı her şey için burası 🎉', 60)],
  },
}));
