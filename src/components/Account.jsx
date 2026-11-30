import { useState } from 'react';
import { CheckCircle2, Eye, EyeOff, KeyRound, LogOut, Shield, Trash2, UserCog, Users } from 'lucide-react';
import {
  ROLE_LABEL,
  authConfigStore,
  changePassword,
  deleteUser,
  generateTempPassword,
  logout,
  resetPassword,
  setRole,
  updateConfig,
  useAccount,
  usersStore,
} from '../lib/auth';
import { useStore } from '../lib/store';
import { copyText, cx, formatDate } from '../lib/utils';
import { Avatar } from './Media';
import { Btn, Card, Modal, Toggle, inputCls, toast } from './ui';

export function RoleBadge({ role, className }) {
  return (
    <span
      className={cx(
        'inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-bold tracking-wider',
        role === 'admin' ? 'bg-amber-400/20 text-amber-300' : role === 'guest' ? 'bg-white/10 text-white/60' : 'bg-meet-accent/25 text-meet-blue',
        className,
      )}
    >
      {ROLE_LABEL[role] || role}
    </span>
  );
}

function PwInput({ value, onChange, placeholder, invalid, autoComplete }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input
        type={show ? 'text' : 'password'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        className={cx(inputCls, 'pr-10', invalid && 'border-meet-red')}
      />
      <button type="button" tabIndex={-1} onClick={() => setShow((v) => !v)} className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded text-white/50 hover:text-white" aria-label="Şifreyi göster/gizle">
        {show ? <EyeOff size={15} /> : <Eye size={15} />}
      </button>
    </div>
  );
}

/** Hesap & Güvenlik: profil bilgisi + şifre değiştirme formu. */
export function AccountSecurity() {
  const acc = useAccount();
  const [f, setF] = useState({ current: '', next: '', next2: '' });
  const [err, setErr] = useState(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!acc) return null;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setDone(false);
    const r = await changePassword(acc.id, f.current, f.next, f.next2);
    setBusy(false);
    if (r.error) {
      setErr(r);
      return;
    }
    setErr(null);
    setDone(true);
    setF({ current: '', next: '', next2: '' });
    toast('Şifreniz başarıyla güncellendi', 'success');
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-4 rounded-xl bg-white/5 p-4">
        <Avatar name={acc.fullName} seed={acc.id} size={52} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate font-medium text-white">{acc.fullName}</span>
            <RoleBadge role={acc.role} />
          </div>
          {acc.username && <div className="text-sm text-white/50">@{acc.username}</div>}
          {acc.createdAt && <div className="text-xs text-white/40">Üyelik: {formatDate(acc.createdAt)}</div>}
        </div>
      </div>

      {acc.guest ? (
        <p className="rounded-xl border border-white/10 px-4 py-3 text-sm text-white/60">
          Misafir olarak devam ediyorsunuz; misafir oturumlarının şifresi yoktur. Kalıcı bir hesap için çıkış yapıp <b>Kayıt Ol</b> sekmesini kullanın.
        </p>
      ) : (
        <form onSubmit={submit} className="space-y-3" noValidate>
          <h3 className="flex items-center gap-2 text-sm font-medium text-white">
            <KeyRound size={16} className="text-meet-blue" /> Şifre değiştir
          </h3>
          <label className="block">
            <span className="mb-1 block text-xs text-white/50">Mevcut şifre</span>
            <PwInput value={f.current} onChange={(v) => setF({ ...f, current: v })} invalid={err?.field === 'current'} autoComplete="current-password" />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-xs text-white/50">Yeni şifre</span>
              <PwInput value={f.next} onChange={(v) => setF({ ...f, next: v })} invalid={err?.field === 'next'} autoComplete="new-password" />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs text-white/50">Yeni şifre (tekrar)</span>
              <PwInput value={f.next2} onChange={(v) => setF({ ...f, next2: v })} invalid={err?.field === 'next2'} autoComplete="new-password" />
            </label>
          </div>
          {err && <p className="rounded-lg bg-meet-red/15 px-3 py-2 text-sm text-rose-200">{err.error}</p>}
          {done && (
            <p className="flex items-center gap-2 rounded-lg bg-emerald-500/15 px-3 py-2 text-sm text-emerald-200">
              <CheckCircle2 size={16} /> Şifreniz başarıyla güncellendi. Bir sonraki girişte yeni şifreniz geçerli.
            </p>
          )}
          <div className="flex justify-end">
            <Btn type="submit" disabled={busy}>
              Şifreyi güncelle
            </Btn>
          </div>
        </form>
      )}

      <div className="flex justify-end border-t border-white/5 pt-4">
        <Btn variant="danger" onClick={logout}>
          <LogOut size={15} /> Çıkış Yap
        </Btn>
      </div>
    </div>
  );
}

/** Sol alt köşedeki profil kartı. */
export function ProfileCard({ onOpenAccount, compact }) {
  const acc = useAccount();
  if (!acc) return null;
  if (compact) {
    return (
      <button type="button" onClick={onOpenAccount} title={`${acc.fullName} — Hesap`} className="relative flex w-full flex-col items-center gap-1 rounded-xl py-1.5 text-[10px] text-white/60 hover:bg-white/5 md:w-16 md:py-2 md:text-[11px]">
        <Avatar name={acc.fullName} seed={acc.id} size={28} />
        Profil
      </button>
    );
  }
  return (
    <div className="w-full rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
      <button type="button" onClick={onOpenAccount} className="flex w-full items-center gap-2.5 rounded-lg p-1 text-left hover:bg-white/5" title="Hesap & Güvenlik">
        <Avatar name={acc.fullName} seed={acc.id} size={36} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm text-white">{acc.fullName}</span>
          <span className="flex items-center gap-1.5">
            <span className="truncate text-xs text-white/45">{acc.username ? `@${acc.username}` : 'misafir'}</span>
            <RoleBadge role={acc.role} />
          </span>
        </span>
      </button>
      <button type="button" onClick={logout} className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs text-white/60 transition hover:bg-meet-red/15 hover:text-rose-200">
        <LogOut size={13} /> Çıkış Yap
      </button>
    </div>
  );
}

// ═══════════════════════ Yönetim Paneli ═══════════════════════
export function AdminPanel() {
  const acc = useAccount();
  const users = useStore(usersStore);
  const cfg = useStore(authConfigStore);
  const [resetFor, setResetFor] = useState(null);
  const [deleteFor, setDeleteFor] = useState(null);

  if (acc?.role !== 'admin') return <p className="p-8 text-white/60">Bu sayfayı yalnızca yöneticiler görebilir.</p>;

  const report = (r, okMsg) => (r.error ? toast(r.error, 'error') : toast(okMsg, 'success'));
  const admins = users.filter((u) => u.role === 'admin').length;

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 lg:px-8">
      <div className="mb-6">
        <h1 className="flex items-center gap-2 text-2xl font-normal text-white">
          <Shield size={22} className="text-amber-300" /> Yönetim Paneli
        </h1>
        <p className="mt-1 text-sm text-white/50">Kullanıcı hesapları ve erişim ayarları (bu tarayıcıda saklanır).</p>
      </div>

      <div className="mb-5 grid grid-cols-3 gap-3">
        {[
          ['Toplam hesap', users.length],
          ['Yönetici', admins],
          ['Üye', users.length - admins],
        ].map(([l, v]) => (
          <div key={l} className="rounded-2xl border border-white/5 bg-meet-surface p-4">
            <div className="font-mono text-2xl text-white">{v}</div>
            <div className="text-xs text-white/50">{l}</div>
          </div>
        ))}
      </div>

      <Card title="Erişim ayarları" icon={UserCog} className="mb-5">
        <div className="flex items-center gap-3">
          <Toggle checked={cfg.guestAllowed} onChange={(v) => updateConfig({ guestAllowed: v })} label="Misafir katılımı" />
          <div>
            <div className="text-sm text-white">Misafir katılımına izin ver</div>
            <div className="text-xs text-white/50">{cfg.guestAllowed ? 'Giriş ekranında "Misafir olarak devam et" görünür.' : 'Misafir Katılımı Kapalı — yalnızca kayıtlı hesaplar girebilir.'}</div>
          </div>
        </div>
      </Card>

      <Card title="Kullanıcı Yönetimi" icon={Users}>
        <div className="-mx-4 overflow-x-auto sm:-mx-5">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead>
              <tr className="border-b border-white/5 text-xs uppercase tracking-wide text-white/40">
                <th className="px-5 py-2 font-medium">Kullanıcı</th>
                <th className="px-3 py-2 font-medium">Rol</th>
                <th className="px-3 py-2 font-medium">Kayıt</th>
                <th className="px-3 py-2 font-medium">Son giriş</th>
                <th className="px-5 py-2 text-right font-medium">İşlemler</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => {
                const self = u.id === acc.id;
                return (
                  <tr key={u.id} className="border-b border-white/5 last:border-0 hover:bg-white/[0.02]">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <Avatar name={u.fullName} seed={u.id} size={34} />
                        <div className="min-w-0">
                          <div className="truncate text-white">
                            {u.fullName} {self && <span className="text-xs text-white/40">(siz)</span>}
                          </div>
                          <div className="text-xs text-white/45">@{u.username}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <select
                        value={u.role}
                        disabled={self}
                        onChange={(e) => report(setRole(acc.id, u.id, e.target.value), `${u.fullName} artık ${e.target.value === 'admin' ? 'Admin' : 'Üye'}`)}
                        className="rounded-lg border border-meet-border bg-meet-bg px-2 py-1.5 text-sm text-white outline-none focus:border-meet-blue disabled:opacity-50"
                        aria-label={`${u.username} rolü`}
                      >
                        <option value="admin">Admin</option>
                        <option value="user">Üye</option>
                      </select>
                    </td>
                    <td className="px-3 py-3 text-xs text-white/55">{formatDate(u.createdAt, { day: 'numeric', month: 'short', year: 'numeric' })}</td>
                    <td className="px-3 py-3 text-xs text-white/55">{u.lastLoginAt ? formatDate(u.lastLoginAt, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—'}</td>
                    <td className="px-5 py-3">
                      <div className="flex justify-end gap-1">
                        <Btn variant="subtle" className="px-3 py-1.5 text-xs" onClick={() => setResetFor(u)} title="Şifre sıfırla">
                          <KeyRound size={13} /> Şifre sıfırla
                        </Btn>
                        <Btn variant="ghost" className="px-2 py-1.5 text-xs hover:text-rose-300" disabled={self} onClick={() => setDeleteFor(u)} title={self ? 'Kendi hesabınızı silemezsiniz' : 'Sil'}>
                          <Trash2 size={14} />
                        </Btn>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {resetFor && <ResetPasswordModal user={resetFor} actorId={acc.id} onClose={() => setResetFor(null)} />}
      {deleteFor && (
        <Modal
          title="Kullanıcıyı sil"
          onClose={() => setDeleteFor(null)}
          footer={
            <>
              <Btn variant="ghost" onClick={() => setDeleteFor(null)}>Vazgeç</Btn>
              <Btn
                variant="danger"
                onClick={() => {
                  report(deleteUser(acc.id, deleteFor.id), `${deleteFor.fullName} silindi`);
                  setDeleteFor(null);
                }}
              >
                <Trash2 size={15} /> Kalıcı olarak sil
              </Btn>
            </>
          }
        >
          <p className="text-sm text-white/70">
            <b className="text-white">{deleteFor.fullName}</b> (@{deleteFor.username}) hesabı silinecek. Bu işlem geri alınamaz.
          </p>
        </Modal>
      )}
    </div>
  );
}

function ResetPasswordModal({ user, actorId, onClose }) {
  const [pw, setPw] = useState(generateTempPassword);
  const [err, setErr] = useState(null);
  const [done, setDone] = useState(false);

  const save = async () => {
    const r = await resetPassword(actorId, user.id, pw);
    if (r.error) return setErr(r.error);
    setDone(true);
    toast(`${user.fullName} için şifre sıfırlandı`, 'success');
  };

  return (
    <Modal
      title="Şifre sıfırla"
      onClose={onClose}
      footer={
        done ? (
          <Btn onClick={onClose}>Tamam</Btn>
        ) : (
          <>
            <Btn variant="ghost" onClick={onClose}>Vazgeç</Btn>
            <Btn onClick={save}>Şifreyi sıfırla</Btn>
          </>
        )
      }
    >
      <p className="mb-3 text-sm text-white/70">
        <b className="text-white">{user.fullName}</b> (@{user.username}) için yeni şifre belirleyin. Kullanıcıya bu şifreyi iletin; giriş yaptıktan sonra Hesap & Güvenlik'ten değiştirebilir.
      </p>
      <div className="flex gap-2">
        <input value={pw} onChange={(e) => (setPw(e.target.value), setErr(null))} disabled={done} className={cx(inputCls, 'font-mono')} aria-label="Yeni şifre" />
        <Btn variant="subtle" className="shrink-0 rounded-lg" onClick={async () => (await copyText(pw)) && toast('Şifre kopyalandı', 'success')}>
          Kopyala
        </Btn>
        {!done && (
          <Btn variant="ghost" className="shrink-0" onClick={() => setPw(generateTempPassword())}>
            Yeni üret
          </Btn>
        )}
      </div>
      {err && <p className="mt-2 text-sm text-rose-300">{err}</p>}
      {done && (
        <p className="mt-3 flex items-center gap-2 text-sm text-emerald-300">
          <CheckCircle2 size={16} /> Şifre güncellendi.
        </p>
      )}
    </Modal>
  );
}
