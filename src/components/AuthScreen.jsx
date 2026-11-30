import { useState } from 'react';
import { ArrowRight, Eye, EyeOff, Info, KeyRound, Loader2, LogIn, ShieldCheck, User, UserPlus, UserRound, VideoIcon } from 'lucide-react';
import { authConfigStore, login, loginGuest, register } from '../lib/auth';
import { useStore } from '../lib/store';
import { cx } from '../lib/utils';

const glassInput =
  'w-full rounded-xl border border-white/15 bg-white/[0.06] py-3 pl-11 pr-3 text-sm text-white outline-none backdrop-blur placeholder:text-white/35 transition focus:border-meet-blue focus:bg-white/[0.09]';

function Field({ icon: Icon, label, error, children }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium text-white/60">{label}</span>
      <span className="relative block">
        <Icon size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-white/40" />
        {children}
      </span>
      {error && <span className="mt-1 block text-xs text-rose-300">{error}</span>}
    </label>
  );
}

function PasswordInput({ value, onChange, placeholder, autoComplete, invalid, autoFocus }) {
  const [show, setShow] = useState(false);
  return (
    <>
      <input
        type={show ? 'text' : 'password'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        autoFocus={autoFocus}
        className={cx(glassInput, 'pr-11', invalid && 'border-rose-400/70')}
      />
      <button
        type="button"
        onClick={() => setShow((v) => !v)}
        className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-white/50 hover:bg-white/10 hover:text-white"
        aria-label={show ? 'Şifreyi gizle' : 'Şifreyi göster'}
        tabIndex={-1}
      >
        {show ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
    </>
  );
}

export default function AuthScreen({ invite }) {
  const cfg = useStore(authConfigStore);
  const [tab, setTab] = useState('login'); // 'login' | 'register'
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [field, setField] = useState(null);

  const [lu, setLu] = useState('');
  const [lp, setLp] = useState('');
  const [rf, setRf] = useState({ fullName: '', username: '', password: '', password2: '' });
  const [guestName, setGuestName] = useState('');
  const [guestError, setGuestError] = useState(null);

  const switchTab = (t) => {
    setTab(t);
    setError(null);
    setField(null);
  };

  const run = async (fn) => {
    setBusy(true);
    setError(null);
    setField(null);
    const r = await fn();
    setBusy(false);
    if (r?.error) {
      setError(r.error);
      setField(r.field || null);
    }
  };

  const onLogin = (e) => {
    e.preventDefault();
    run(() => login(lu, lp));
  };
  const onRegister = (e) => {
    e.preventDefault();
    run(() => register(rf));
  };
  const onGuest = (e) => {
    e.preventDefault();
    const r = loginGuest(guestName);
    setGuestError(r.error || null);
  };

  return (
    <div className="relative flex min-h-full items-center justify-center overflow-hidden px-4 py-10">
      {/* Arka plan: renkli bulanık lekeler */}
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -left-32 -top-32 h-[28rem] w-[28rem] rounded-full bg-meet-accent/40 blur-[110px]" />
        <div className="absolute -bottom-40 -right-24 h-[30rem] w-[30rem] rounded-full bg-fuchsia-600/25 blur-[120px]" />
        <div className="absolute left-1/2 top-1/3 h-72 w-72 -translate-x-1/2 rounded-full bg-sky-500/20 blur-[100px]" />
        <div
          className="absolute inset-0 opacity-[0.07]"
          style={{ backgroundImage: 'radial-gradient(rgba(255,255,255,0.8) 1px, transparent 1px)', backgroundSize: '26px 26px' }}
        />
      </div>

      <div className="relative z-10 grid w-full max-w-5xl items-center gap-10 lg:grid-cols-[1fr_440px]">
        {/* Sol: tanıtım */}
        <div className="hidden lg:block">
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-meet-accent shadow-lg shadow-meet-accent/40">
              <VideoIcon size={24} className="text-white" />
            </span>
            <span className="text-3xl font-medium text-white">Geams</span>
          </div>
          <h1 className="mt-8 text-5xl font-light leading-tight text-white">
            Ekibinle buluş,
            <br />
            <span className="bg-gradient-to-r from-meet-blue to-fuchsia-300 bg-clip-text text-transparent">her yerden.</span>
          </h1>
          <p className="mt-4 max-w-md text-white/60">Kurulum yok, sunucu yok. Tarayıcıdan tarayıcıya şifreli görüntülü görüşme, ekran paylaşımı, sohbet ve sanal arka planlar.</p>
          <ul className="mt-8 space-y-3 text-sm text-white/70">
            {['Uçtan uca şifreli P2P WebRTC', 'Yapay zekâ destekli sanal arka plan', 'Takvim, geçmiş ve toplantı özetleri'].map((t) => (
              <li key={t} className="flex items-center gap-2">
                <ShieldCheck size={16} className="text-meet-blue" /> {t}
              </li>
            ))}
          </ul>
        </div>

        {/* Sağ: cam kart */}
        <div className="pop-in rounded-3xl border border-white/15 bg-white/[0.07] p-6 shadow-[0_20px_80px_-20px_rgba(0,0,0,0.7)] backdrop-blur-2xl sm:p-8">
          <div className="mb-6 flex items-center gap-3 lg:hidden">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-meet-accent">
              <VideoIcon size={20} className="text-white" />
            </span>
            <span className="text-2xl font-medium text-white">Geams</span>
          </div>

          {invite?.roomId && (
            <div className="mb-5 rounded-xl border border-meet-accent/40 bg-meet-accent/15 px-4 py-3 text-sm text-white/85">
              <span className="font-mono text-meet-blue">{invite.roomId}</span> toplantısına davet edildiniz. Katılmak için giriş yapın{cfg.guestAllowed ? ' veya misafir olarak devam edin' : ''}.
            </div>
          )}

          {/* Sekmeler */}
          <div className="relative mb-6 grid grid-cols-2 rounded-xl bg-black/25 p-1" role="tablist">
            <span className={cx('absolute bottom-1 top-1 w-[calc(50%-4px)] rounded-lg bg-white/15 shadow transition-all duration-300', tab === 'login' ? 'left-1' : 'left-[calc(50%+3px)]')} />
            {[
              ['login', 'Giriş Yap', LogIn],
              ['register', 'Kayıt Ol', UserPlus],
            ].map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                onClick={() => switchTab(id)}
                className={cx('relative z-10 flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-medium transition', tab === id ? 'text-white' : 'text-white/55 hover:text-white/80')}
              >
                <Icon size={16} /> {label}
              </button>
            ))}
          </div>

          {tab === 'login' ? (
            <form onSubmit={onLogin} className="space-y-4" noValidate>
              <Field icon={User} label="Kullanıcı adı">
                <input value={lu} onChange={(e) => setLu(e.target.value)} autoComplete="username" autoFocus placeholder="kullanici_adi" className={glassInput} />
              </Field>
              <Field icon={KeyRound} label="Şifre">
                <PasswordInput value={lp} onChange={setLp} placeholder="••••••" autoComplete="current-password" />
              </Field>
              {error && <ErrorBox>{error}</ErrorBox>}
              <SubmitButton busy={busy}>Giriş Yap</SubmitButton>
              <div className="flex items-start gap-2.5 rounded-xl border border-sky-300/20 bg-sky-400/10 px-3.5 py-2.5 text-xs text-sky-100/90">
                <Info size={15} className="mt-0.5 shrink-0 text-sky-300" />
                <span>
                  Varsayılan Yönetici Girişi: Kullanıcı Adı: <code className="rounded bg-black/30 px-1 font-mono">admin</code> | Şifre:{' '}
                  <code className="rounded bg-black/30 px-1 font-mono">admin</code>
                </span>
              </div>
            </form>
          ) : (
            <form onSubmit={onRegister} className="space-y-4" noValidate>
              <Field icon={UserRound} label="Ad Soyad" error={field === 'fullName' && error}>
                <input value={rf.fullName} onChange={(e) => setRf({ ...rf, fullName: e.target.value })} autoComplete="name" autoFocus placeholder="Zeynep Kaya" className={cx(glassInput, field === 'fullName' && 'border-rose-400/70')} />
              </Field>
              <Field icon={User} label="Kullanıcı adı" error={field === 'username' && error}>
                <input
                  value={rf.username}
                  onChange={(e) => setRf({ ...rf, username: e.target.value.toLowerCase().replace(/\s/g, '') })}
                  autoComplete="username"
                  placeholder="zeynep.kaya"
                  className={cx(glassInput, field === 'username' && 'border-rose-400/70')}
                />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field icon={KeyRound} label="Şifre" error={field === 'password' && error}>
                  <PasswordInput value={rf.password} onChange={(v) => setRf({ ...rf, password: v })} placeholder="En az 4 karakter" autoComplete="new-password" invalid={field === 'password'} />
                </Field>
                <Field icon={KeyRound} label="Şifre (tekrar)" error={field === 'password2' && error}>
                  <PasswordInput value={rf.password2} onChange={(v) => setRf({ ...rf, password2: v })} placeholder="Tekrar girin" autoComplete="new-password" invalid={field === 'password2'} />
                </Field>
              </div>
              {error && !field && <ErrorBox>{error}</ErrorBox>}
              <SubmitButton busy={busy}>Hesap Oluştur</SubmitButton>
              <p className="text-center text-xs text-white/45">Yeni hesaplar "Üye" rolüyle oluşturulur. Hesap verileri yalnızca bu tarayıcıda saklanır.</p>
            </form>
          )}

          {cfg.guestAllowed && (
            <>
              <div className="my-6 flex items-center gap-3 text-xs text-white/40">
                <span className="h-px flex-1 bg-white/15" /> veya <span className="h-px flex-1 bg-white/15" />
              </div>
              <form onSubmit={onGuest} className="flex flex-col gap-2 sm:flex-row">
                <div className="relative flex-1">
                  <UserRound size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-white/40" />
                  <input value={guestName} onChange={(e) => setGuestName(e.target.value)} placeholder="Adınız" aria-label="Misafir adı" className={glassInput} />
                </div>
                <button type="submit" className="flex shrink-0 items-center justify-center gap-1.5 rounded-xl border py-3 border-white/15 px-4 text-sm text-white/85 transition hover:bg-white/10">
                  Misafir olarak devam et <ArrowRight size={15} />
                </button>
              </form>
              {guestError && <p className="mt-2 text-xs text-rose-300">{guestError}</p>}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function ErrorBox({ children }) {
  return <div className="pop-in rounded-xl border border-rose-400/30 bg-rose-500/15 px-3.5 py-2.5 text-sm text-rose-100">{children}</div>;
}

function SubmitButton({ busy, children }) {
  return (
    <button
      type="submit"
      disabled={busy}
      className="flex w-full items-center justify-center gap-2 rounded-xl bg-meet-accent py-3 text-sm font-medium text-white shadow-lg shadow-meet-accent/30 transition hover:brightness-110 disabled:opacity-60"
    >
      {busy && <Loader2 size={16} className="animate-spin" />}
      {children}
    </button>
  );
}
