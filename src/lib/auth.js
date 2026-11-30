// Hesap sistemi — tüm veriler bu tarayıcının localStorage alanında tutulur.
//
// NOT: Bu, sunucusuz bir uygulamada istemci tarafı bir hesap sistemidir. Şifreler
// düz metin olarak değil, rastgele tuzlu SHA-256 özeti olarak saklanır; ancak
// veriler cihazın kendisinde durduğu için gerçek bir sunucu kimlik doğrulamasının
// sağladığı güvenliği sağlamaz (aynı tarayıcıya erişen biri verileri silebilir).

import { useSyncExternalStore } from 'react';
import { createStore, updateSettings } from './store';

export const usersStore = createStore('geams.users.v1', []);
export const sessionStore = createStore('geams.session.v1', null); // { userId } | { guest: true, name }
export const authConfigStore = createStore('geams.authcfg.v1', { guestAllowed: true });

export const updateConfig = (patch) => authConfigStore.set((c) => ({ ...c, ...patch }));

export const ROLE_LABEL = { admin: 'ADMIN', user: 'ÜYE', guest: 'MİSAFİR' };
export const MIN_PASSWORD = 4;

function randomHex(bytes = 16) {
  const a = new Uint8Array(bytes);
  crypto.getRandomValues(a);
  return [...a].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function hashPassword(password, salt) {
  const data = new TextEncoder().encode(`geams:${salt}:${password}`);
  if (globalThis.crypto?.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', data);
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  // HTTPS olmayan ortamlar için yedek (crypto.subtle yalnızca güvenli bağlamda var)
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (const b of data) {
    h1 = Math.imul(h1 ^ b, 16777619) >>> 0;
    h2 = Math.imul(h2 + b, 2246822519) >>> 0;
  }
  return `fnv${h1.toString(16)}${h2.toString(16)}`;
}

async function makeCredentials(password) {
  const salt = randomHex();
  return { salt, hash: await hashPassword(password, salt) };
}

async function verify(user, password) {
  return (await hashPassword(password, user.salt)) === user.hash;
}

export const normalizeUsername = (u) => String(u || '').trim().toLowerCase();

/** Kullanıcı listesi boşsa varsayılan yönetici hesabını oluştur. */
export async function ensureDefaultAdmin() {
  if (usersStore.get().length > 0) return;
  const cred = await makeCredentials('admin');
  if (usersStore.get().length > 0) return; // yarış koruması
  usersStore.set([{ id: 'u-admin', username: 'admin', fullName: 'Sistem Yöneticisi', role: 'admin', ...cred, createdAt: Date.now(), lastLoginAt: null }]);
}

function startSession(user) {
  sessionStore.set({ userId: user.id, at: Date.now() });
  usersStore.set((list) => list.map((u) => (u.id === user.id ? { ...u, lastLoginAt: Date.now() } : u)));
  updateSettings({ name: user.fullName });
}

export async function login(username, password) {
  const uname = normalizeUsername(username);
  if (!uname || !password) return { error: 'Kullanıcı adı ve şifre gerekli.' };
  const user = usersStore.get().find((u) => u.username === uname);
  if (!user || !(await verify(user, password))) return { error: 'Kullanıcı adı veya şifre hatalı.' };
  startSession(user);
  return { user };
}

export async function register({ fullName, username, password, password2 }) {
  const name = String(fullName || '').trim();
  const uname = normalizeUsername(username);
  if (name.length < 2) return { error: 'Lütfen ad soyad girin.', field: 'fullName' };
  if (!/^[a-z0-9._-]{3,20}$/.test(uname))
    return { error: 'Kullanıcı adı 3–20 karakter olmalı; yalnızca harf, rakam, nokta, tire ve alt çizgi içerebilir.', field: 'username' };
  if (usersStore.get().some((u) => u.username === uname)) return { error: 'Bu kullanıcı adı zaten kullanımda.', field: 'username' };
  if (!password || password.length < MIN_PASSWORD) return { error: `Şifre en az ${MIN_PASSWORD} karakter olmalı.`, field: 'password' };
  if (password2 !== undefined && password !== password2) return { error: 'Şifreler uyuşmuyor.', field: 'password2' };
  const user = { id: `u-${randomHex(6)}`, username: uname, fullName: name.slice(0, 60), role: 'user', ...(await makeCredentials(password)), createdAt: Date.now(), lastLoginAt: null };
  usersStore.set((list) => [...list, user]);
  startSession(user);
  return { user };
}

export function loginGuest(name) {
  const n = String(name || '').trim();
  if (!authConfigStore.get().guestAllowed) return { error: 'Misafir katılımı yönetici tarafından kapatıldı.' };
  if (n.length < 2) return { error: 'Lütfen adınızı girin.' };
  sessionStore.set({ guest: true, name: n.slice(0, 40), at: Date.now() });
  updateSettings({ name: n.slice(0, 40) });
  return { ok: true };
}

export function logout() {
  sessionStore.set(null);
}

export async function changePassword(userId, current, next, next2) {
  const user = usersStore.get().find((u) => u.id === userId);
  if (!user) return { error: 'Hesap bulunamadı.' };
  if (!current) return { error: 'Mevcut şifrenizi girin.', field: 'current' };
  if (!(await verify(user, current))) return { error: 'Mevcut şifreniz hatalı.', field: 'current' };
  if (!next || !next2) return { error: 'Yeni şifre alanları boş bırakılamaz.', field: 'next' };
  if (next.length < MIN_PASSWORD) return { error: `Yeni şifre en az ${MIN_PASSWORD} karakter olmalı.`, field: 'next' };
  if (next !== next2) return { error: 'Yeni şifreler uyuşmuyor.', field: 'next2' };
  if (next === current) return { error: 'Yeni şifre mevcut şifreyle aynı olamaz.', field: 'next' };
  const cred = await makeCredentials(next);
  usersStore.set((list) => list.map((u) => (u.id === userId ? { ...u, ...cred, passwordChangedAt: Date.now() } : u)));
  return { ok: true };
}

// ───────────── Yönetici işlemleri ─────────────
function assertAdmin(actorId) {
  const actor = usersStore.get().find((u) => u.id === actorId);
  return actor?.role === 'admin';
}

const adminCount = () => usersStore.get().filter((u) => u.role === 'admin').length;

export function setRole(actorId, userId, role) {
  if (!assertAdmin(actorId)) return { error: 'Yetkiniz yok.' };
  if (actorId === userId) return { error: 'Kendi rolünüzü değiştiremezsiniz.' };
  const target = usersStore.get().find((u) => u.id === userId);
  if (!target) return { error: 'Kullanıcı bulunamadı.' };
  if (target.role === 'admin' && role !== 'admin' && adminCount() <= 1) return { error: 'Sistemde en az bir yönetici kalmalı.' };
  usersStore.set((list) => list.map((u) => (u.id === userId ? { ...u, role } : u)));
  return { ok: true };
}

export function deleteUser(actorId, userId) {
  if (!assertAdmin(actorId)) return { error: 'Yetkiniz yok.' };
  if (actorId === userId) return { error: 'Kendi hesabınızı silemezsiniz.' };
  const target = usersStore.get().find((u) => u.id === userId);
  if (target?.role === 'admin' && adminCount() <= 1) return { error: 'Sistemde en az bir yönetici kalmalı.' };
  usersStore.set((list) => list.filter((u) => u.id !== userId));
  return { ok: true };
}

export async function resetPassword(actorId, userId, newPassword) {
  if (!assertAdmin(actorId)) return { error: 'Yetkiniz yok.' };
  if (!newPassword || newPassword.length < MIN_PASSWORD) return { error: `Şifre en az ${MIN_PASSWORD} karakter olmalı.` };
  const cred = await makeCredentials(newPassword);
  usersStore.set((list) => list.map((u) => (u.id === userId ? { ...u, ...cred, passwordChangedAt: Date.now() } : u)));
  return { ok: true };
}

export function generateTempPassword() {
  const chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const a = new Uint32Array(10);
  crypto.getRandomValues(a);
  return [...a].map((v) => chars[v % chars.length]).join('');
}

// ───────────── React ─────────────
function resolveAccount() {
  const s = sessionStore.get();
  if (!s) return null;
  if (s.guest) return authConfigStore.get().guestAllowed ? { id: 'guest', guest: true, fullName: s.name, username: null, role: 'guest' } : null;
  const u = usersStore.get().find((x) => x.id === s.userId);
  return u ? { id: u.id, fullName: u.fullName, username: u.username, role: u.role, createdAt: u.createdAt, passwordChangedAt: u.passwordChangedAt } : null;
}

let cached = null;
let cacheKey = '';
function snapshot() {
  const key = JSON.stringify([sessionStore.get(), authConfigStore.get().guestAllowed, usersStore.get().map((u) => [u.id, u.role, u.fullName, u.passwordChangedAt])]);
  if (key !== cacheKey) {
    cacheKey = key;
    cached = resolveAccount();
  }
  return cached;
}
function subscribeAll(l) {
  const a = sessionStore.subscribe(l);
  const b = usersStore.subscribe(l);
  const c = authConfigStore.subscribe(l);
  return () => (a(), b(), c());
}

/** Oturumdaki hesap (kullanıcı / misafir) veya null. */
export function useAccount() {
  return useSyncExternalStore(subscribeAll, snapshot, snapshot);
}
