import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarDays,
  CalendarPlus,
  Clock3,
  Copy,
  History,
  Home,
  Keyboard,
  Link2,
  Mic,
  Pencil,
  Phone,
  Plus,
  RotateCcw,
  Settings,
  Shield,
  MessagesSquare,
  Search,
  Star,
  Trash2,
  Users,
  Video,
  VideoIcon,
} from 'lucide-react';
import GreenRoom from './GreenRoom';
import Channels from './Channels';
import { AdminPanel, ProfileCard } from './Account';
import { useAccount } from '../lib/auth';
import SettingsModal from './SettingsModal';
import { Avatar } from './Media';
import { Btn, Card, Modal, inputCls, toast } from './ui';
import { STATUS, TEAM, historyStore, meetingsStore, settingsStore, updateSettings, useStore } from '../lib/store';
import { generateRoomId, sanitizeRoomId } from '../lib/room';
import { localMedia } from '../lib/localMedia';
import { copyText, cx, dayLabel, formatDuration, formatTime, inviteLink, parseRoomInput } from '../lib/utils';

const NAV = [
  { id: 'home', label: 'Ana Sayfa', icon: Home },
  { id: 'channels', label: 'Kanallar', icon: MessagesSquare },
  { id: 'calendar', label: 'Takvim', icon: CalendarDays },
  { id: 'history', label: 'Geçmiş', icon: History },
  { id: 'people', label: 'Kişiler', icon: Users },
];

function greeting(d) {
  const h = d.getHours();
  if (h >= 5 && h < 12) return 'Günaydın';
  if (h >= 12 && h < 18) return 'İyi günler';
  if (h >= 18 && h < 23) return 'İyi akşamlar';
  return 'İyi geceler';
}

function useNow(interval = 1000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), interval);
    return () => clearInterval(t);
  }, [interval]);
  return now;
}

function StatusDot({ status, className }) {
  return <span className={cx('block h-3 w-3 rounded-full ring-2 ring-meet-surface', className)} style={{ background: STATUS[status]?.color }} title={STATUS[status]?.label} />;
}

// ════════════════════════════════════════════════════════════════
export default function Dashboard({ onJoin, invite }) {
  const settings = useStore(settingsStore);
  const account = useAccount();
  const [view, setView] = useState('home');
  const [showSettings, setShowSettings] = useState(null); // null | 'general' | 'account'
  const nav = account?.role === 'admin' ? [...NAV, { id: 'admin', label: 'Yönetim', icon: Shield }] : NAV;

  useEffect(() => {
    if (view === 'admin' && account?.role !== 'admin') setView('home');
  }, [view, account]);
  const [laterLink, setLaterLink] = useState(null);
  const [scheduleOpen, setScheduleOpen] = useState(null); // varsayılan değerlerle takvim formu
  const nameRef = useRef(null);

  // Kamera yalnızca Ana Sayfa'daki Green Room görünürken çalışsın (gizlilik).
  useEffect(() => {
    localMedia.setVideoActive(view === 'home');
  }, [view]);

  const join = ({ roomId, title, audioOnly = false }) => {
    if (!settings.name.trim()) {
      setView('home');
      toast('Toplantıya katılmadan önce adınızı yazın', 'error');
      setTimeout(() => nameRef.current?.focus(), 50);
      return;
    }
    onJoin({ roomId: sanitizeRoomId(roomId), title, audioOnly });
  };

  const startInstant = (opts = {}) => join({ roomId: generateRoomId(), title: opts.title || 'Anında toplantı', audioOnly: !!opts.audioOnly });

  const createLaterLink = async () => {
    const roomId = generateRoomId();
    const link = inviteLink(roomId);
    const ok = await copyText(link);
    setLaterLink({ roomId, link, copied: ok });
  };

  const quickCall = async (person) => {
    const roomId = generateRoomId();
    const ok = await copyText(inviteLink(roomId));
    if (ok) toast(`Davet linki kopyalandı — ${person.name.split(' ')[0]} ile paylaşın`, 'success');
    join({ roomId, title: `${person.name} ile hızlı görüşme` });
  };

  const ctx = { join, startInstant, createLaterLink, quickCall, setView, openSchedule: setScheduleOpen };

  // Komut paleti (Ctrl+K) komutları
  const cmdRef = useRef({});
  cmdRef.current = {
    nav: (d) => setView(d.view),
    instant: () => startInstant(),
    audio: () => startInstant({ audioOnly: true, title: 'Sesli oda' }),
    later: () => createLaterLink(),
    schedule: () => setScheduleOpen({}),
    settings: () => setShowSettings('general'),
    account: () => setShowSettings('account'),
    joinCode: (d) => join({ roomId: d.roomId, title: `Oda: ${d.roomId}` }),
  };
  useEffect(() => {
    const onCmd = (e) => cmdRef.current[e.detail?.name]?.(e.detail);
    window.addEventListener('geams:command', onCmd);
    return () => window.removeEventListener('geams:command', onCmd);
  }, []);

  return (
    <div className="flex h-full flex-col-reverse md:flex-row">
      {/* ── Teams tarzı sol menü (mobilde alt bar) ── */}
      <nav className="flex shrink-0 items-center justify-around border-t border-white/5 bg-[#0b0c0d] px-1 py-1 md:w-[76px] md:flex-col md:justify-start md:gap-1 md:border-r md:border-t-0 md:py-3 xl:w-60 xl:items-stretch xl:px-3">
        <div className="mb-3 hidden items-center gap-2.5 md:flex xl:px-2">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-meet-accent" title="Geams">
            <VideoIcon size={20} className="text-white" />
          </span>
          <span className="hidden text-lg font-medium text-white xl:inline">Geams</span>
        </div>
        {nav.map((n) => (
          <RailButton key={n.id} active={view === n.id} onClick={() => setView(n.id)} icon={n.icon} label={n.label} />
        ))}
        <div className="hidden flex-1 md:block" />
        <RailButton onClick={() => setShowSettings('general')} icon={Settings} label="Ayarlar" />
        <div className="min-w-0 flex-1 md:mt-2 md:flex-none xl:hidden">
          <ProfileCard compact onOpenAccount={() => setShowSettings('account')} />
        </div>
        <div className="mt-2 hidden xl:block">
          <ProfileCard onOpenAccount={() => setShowSettings('account')} />
        </div>
      </nav>

      <main className={cx('thin-scroll min-h-0 flex-1', view === 'channels' ? 'overflow-hidden' : 'overflow-y-auto')}>
        {view === 'home' && <HomeView ctx={ctx} invite={invite} nameRef={nameRef} />}
        {view === 'calendar' && <CalendarView ctx={ctx} />}
        {view === 'history' && <HistoryView ctx={ctx} />}
        {view === 'people' && <PeopleView ctx={ctx} />}
        {view === 'admin' && <AdminPanel />}
        {view === 'channels' && <Channels />}
      </main>

      {showSettings && <SettingsModal initialTab={showSettings} onClose={() => setShowSettings(null)} />}
      {laterLink && (
        <LaterLinkModal
          data={laterLink}
          onClose={() => setLaterLink(null)}
          onSchedule={() => {
            setScheduleOpen({ roomId: laterLink.roomId, title: '' });
            setLaterLink(null);
          }}
          onStart={() => {
            setLaterLink(null);
            join({ roomId: laterLink.roomId, title: 'Toplantı' });
          }}
        />
      )}
      {scheduleOpen && <ScheduleModal initial={scheduleOpen} onClose={() => setScheduleOpen(null)} />}
    </div>
  );
}

function RailButton({ active, onClick, icon: Icon, label }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      className={cx(
        'relative flex min-w-0 flex-1 flex-col items-center gap-1 rounded-xl py-1.5 text-[10px] transition md:w-16 md:flex-none md:py-2 md:text-[11px] xl:w-full xl:flex-row xl:gap-3 xl:px-2 xl:py-1.5 xl:text-sm',
        active ? 'text-meet-blue' : 'text-white/55 hover:bg-white/5 hover:text-white',
      )}
    >
      {active && <span className="absolute left-0 top-1/2 hidden h-8 w-[3px] -translate-y-1/2 rounded-r bg-meet-accent md:block xl:-left-3" />}
      <span className={cx('flex h-8 w-12 shrink-0 items-center justify-center rounded-full transition xl:w-9 xl:rounded-lg', active && 'bg-meet-accent/20')}>
        <Icon size={21} />
      </span>
      <span className="max-w-full truncate">{label}</span>
    </button>
  );
}

// ════════════════════════════ ANA SAYFA ════════════════════════════
function HomeView({ ctx, invite, nameRef }) {
  const settings = useStore(settingsStore);
  const meetings = useStore(meetingsStore);
  const history = useStore(historyStore);
  const now = useNow(1000);
  const [code, setCode] = useState(invite?.roomId || '');
  const [menuOpen, setMenuOpen] = useState(false);

  const upcoming = useMemo(
    () => meetings.filter((m) => m.start + m.duration * 60000 > Date.now()).sort((a, b) => a.start - b.start).slice(0, 3),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [meetings, Math.floor(now.getTime() / 60000)],
  );

  const firstName = settings.name.trim().split(/\s+/)[0];
  const joinCode = (e) => {
    e.preventDefault();
    const id = sanitizeRoomId(parseRoomInput(code));
    if (id) ctx.join({ roomId: id, title: invite && invite.roomId === id ? 'Davetli toplantı' : `Oda: ${id}`, audioOnly: invite?.roomId === id && invite.audioOnly });
  };

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-5 sm:px-6 lg:px-8">
      {/* ── Üst karşılama alanı ── */}
      <header className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <p className="text-sm text-white/50">{now.toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
          <h1 className="mt-1 text-2xl font-normal text-white sm:text-3xl">
            {greeting(now)},{' '}
            <label className="group relative inline-flex cursor-text items-center gap-1 align-baseline">
              <input
                ref={nameRef}
                value={settings.name}
                onChange={(e) => updateSettings({ name: e.target.value.slice(0, 40) })}
                placeholder="adını yaz"
                size={Math.max(6, settings.name.length || 8)}
                className="rounded-md border-b-2 border-dashed border-meet-blue/50 bg-transparent px-1 text-meet-blue outline-none placeholder:text-meet-blue/50 focus:border-solid focus:border-meet-blue focus:bg-white/5"
                aria-label="Görünen adınız"
              />
              <Pencil size={15} className="text-white/40 group-hover:text-white/70" />
            </label>
            .
          </h1>
          <p className="mt-1 text-white/60">{firstName ? 'Ekibinle buluşmaya hazır mısın?' : 'Başlamadan önce adını yaz, ekibin seni tanısın.'}</p>
        </div>
        <div className="flex items-center gap-3 self-start lg:self-auto">
        <button
          type="button"
          onClick={() => window.dispatchEvent(new Event('geams:palette'))}
          className="flex items-center gap-2 rounded-xl border border-white/10 bg-meet-surface px-3 py-2.5 text-sm text-white/55 transition hover:border-white/25 hover:text-white"
          title="Komut paleti (Ctrl+K)"
        >
          <Search size={16} />
          <span className="hidden sm:inline">Komut ara</span>
          <kbd className="hidden rounded border border-white/15 px-1.5 font-mono text-[11px] sm:inline">Ctrl K</kbd>
        </button>
        <div className="flex items-center gap-4 rounded-2xl border border-white/5 bg-meet-surface px-5 py-3">
          <Clock3 size={22} className="text-meet-blue" />
          <div>
            <div className="font-mono text-3xl tabular-nums tracking-tight text-white">
              {now.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}
              <span className="text-lg text-white/40">:{String(now.getSeconds()).padStart(2, '0')}</span>
            </div>
            <div className="text-xs text-white/50">{now.toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'short' })}</div>
          </div>
        </div>
        </div>
      </header>

      {invite?.roomId && (
        <div className="pop-in mt-5 flex flex-col gap-3 rounded-2xl border border-meet-accent/40 bg-meet-accent/10 p-4 sm:flex-row sm:items-center">
          <div className="flex-1">
            <p className="font-medium text-white">Bir toplantıya davet edildiniz{invite.audioOnly ? ' (sesli oda)' : ''}</p>
            <p className="text-sm text-white/60">
              Oda kodu: <span className="font-mono text-meet-blue">{invite.roomId}</span> — aşağıdan kamera ve mikrofonunuzu kontrol edip katılın.
            </p>
          </div>
          <Btn onClick={() => ctx.join({ roomId: invite.roomId, title: 'Davetli toplantı', audioOnly: invite.audioOnly })}>
            <Video size={16} /> Şimdi katıl
          </Btn>
        </div>
      )}

      {/* ── Hızlı oda şablonları + kodla katıl ── */}
      <div className="mt-5 flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative">
          <Btn className="w-full px-5 py-3 text-[15px] lg:w-auto" onClick={() => setMenuOpen((v) => !v)} aria-expanded={menuOpen}>
            <Plus size={18} /> Yeni toplantı
          </Btn>
          {menuOpen && (
            <>
              <div className="fixed inset-0 z-20" onClick={() => setMenuOpen(false)} />
              <div className="pop-in absolute left-0 top-full z-30 mt-2 w-80 overflow-hidden rounded-xl border border-white/10 bg-meet-surface py-1 shadow-2xl">
                <MenuItem icon={Video} title="Anında toplantı başlat" desc="Green Room ayarlarınızla hemen girin" onClick={() => (setMenuOpen(false), ctx.startInstant())} />
                <MenuItem icon={Link2} title="Daha sonra için link oluştur" desc="Linki kopyala, takvime ekle" onClick={() => (setMenuOpen(false), ctx.createLaterLink())} />
                <MenuItem icon={Mic} title="Sesli oda (Podcast modu)" desc="Kamera kapalı, yüksek kaliteli ses" onClick={() => (setMenuOpen(false), ctx.startInstant({ audioOnly: true, title: 'Sesli oda' }))} />
                <MenuItem icon={CalendarPlus} title="Toplantı planla" desc="Takvime yeni toplantı ekle" onClick={() => (setMenuOpen(false), ctx.openSchedule({}))} />
              </div>
            </>
          )}
        </div>
        <form onSubmit={joinCode} className="flex flex-1 gap-2 lg:max-w-md">
          <div className="relative flex-1">
            <Keyboard size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-white/40" />
            <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Oda kodu veya bağlantı girin" className={cx(inputCls, 'py-3 pl-10')} />
          </div>
          <Btn type="submit" variant="outline" className="rounded-lg px-5" disabled={!sanitizeRoomId(parseRoomInput(code))}>
            Katıl
          </Btn>
        </form>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <TemplateCard icon={Video} color="from-meet-accent/40" title="Anında Toplantı" desc="Rastgele oda kodu ile hemen başla" onClick={() => ctx.startInstant()} />
        <TemplateCard icon={Link2} color="from-sky-500/30" title="Sonrası İçin Link" desc="Linki panoya kopyala, takvime ekle" onClick={ctx.createLaterLink} />
        <TemplateCard icon={Mic} color="from-fuchsia-500/30" title="Sesli Oda" desc="Podcast / Discord modu — kamerasız" onClick={() => ctx.startInstant({ audioOnly: true, title: 'Sesli oda' })} />
      </div>

      {/* ── Green Room + widget'lar ── */}
      <div className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <Card title="Green Room — Hazırlık Stüdyosu" icon={Video}>
          <GreenRoom name={settings.name.trim()} />
        </Card>

        <div className="space-y-5">
          <Card title="Yaklaşan toplantılar" icon={CalendarDays} action={<Btn variant="ghost" className="px-2 py-1 text-xs" onClick={() => ctx.setView('calendar')}>Tümü</Btn>}>
            {upcoming.length === 0 ? (
              <EmptyText>Planlanmış toplantı yok.</EmptyText>
            ) : (
              <div className="space-y-2">
                {upcoming.map((m) => (
                  <MeetingRow key={m.id} m={m} onJoin={() => ctx.join({ roomId: m.roomId, title: m.title })} compact />
                ))}
              </div>
            )}
          </Card>

          <Card title="Son görüşmeler" icon={History} action={<Btn variant="ghost" className="px-2 py-1 text-xs" onClick={() => ctx.setView('history')}>Tümü</Btn>}>
            {history.length === 0 ? (
              <EmptyText>Henüz görüşme yok. İlk toplantınızı başlatın!</EmptyText>
            ) : (
              <div className="space-y-1">
                {history.slice(0, 3).map((h) => (
                  <div key={h.id} className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-white/5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/5 text-white/70">{h.audioOnly ? <Mic size={16} /> : <Video size={16} />}</span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm text-white">{h.title}</div>
                      <div className="text-xs text-white/45">
                        {dayLabel(h.startedAt)} · {formatDuration(h.durationSec)}
                      </div>
                    </div>
                    <Btn variant="ghost" className="px-2 py-1 text-xs" onClick={() => ctx.join({ roomId: h.roomId, title: h.title, audioOnly: h.audioOnly })}>
                      <RotateCcw size={13} /> Bağlan
                    </Btn>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card title="Ekip" icon={Users} action={<Btn variant="ghost" className="px-2 py-1 text-xs" onClick={() => ctx.setView('people')}>Tümü</Btn>}>
            <div className="space-y-1">
              {TEAM.slice(0, 4).map((p) => (
                <PersonRow key={p.id} p={p} onCall={() => ctx.quickCall(p)} compact />
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

function MenuItem({ icon: Icon, title, desc, onClick }) {
  return (
    <button type="button" onClick={onClick} className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-white/5">
      <Icon size={18} className="mt-0.5 text-meet-blue" />
      <span>
        <span className="block text-sm text-white">{title}</span>
        <span className="text-xs text-white/50">{desc}</span>
      </span>
    </button>
  );
}

function TemplateCard({ icon: Icon, title, desc, onClick, color }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx('group flex items-center gap-4 rounded-2xl border border-white/5 bg-gradient-to-br to-meet-surface p-4 text-left transition hover:-translate-y-0.5 hover:border-white/15', color)}
    >
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/10 text-white transition group-hover:scale-105">
        <Icon size={21} />
      </span>
      <span className="min-w-0">
        <span className="block font-medium text-white">{title}</span>
        <span className="block truncate text-xs text-white/55">{desc}</span>
      </span>
    </button>
  );
}

function EmptyText({ children }) {
  return <p className="py-4 text-center text-sm text-white/40">{children}</p>;
}

function MeetingRow({ m, onJoin, onDelete, onCopy, compact }) {
  const live = Date.now() >= m.start - 5 * 60000 && Date.now() <= m.start + m.duration * 60000;
  return (
    <div className={cx('flex items-center gap-3 rounded-xl border p-3', live ? 'border-meet-accent/50 bg-meet-accent/10' : 'border-white/5 bg-white/[0.02]')}>
      <div className="w-14 shrink-0 text-center">
        <div className="font-mono text-base text-white">{formatTime(m.start)}</div>
        <div className="text-[11px] text-white/45">{dayLabel(m.start)}</div>
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium text-white">{m.title}</div>
        <div className="flex items-center gap-2 text-xs text-white/45">
          {m.duration} dk {live && <span className="rounded-full bg-meet-accent px-1.5 py-px text-[10px] font-medium text-white">ŞİMDİ</span>}
          {!compact && <span className="truncate font-mono">{m.roomId}</span>}
        </div>
      </div>
      {onCopy && (
        <button type="button" onClick={onCopy} title="Davet linkini kopyala" className="flex h-8 w-8 items-center justify-center rounded-full text-white/60 hover:bg-white/10">
          <Copy size={15} />
        </button>
      )}
      {onDelete && (
        <button type="button" onClick={onDelete} title="Sil" className="flex h-8 w-8 items-center justify-center rounded-full text-white/60 hover:bg-white/10 hover:text-meet-red">
          <Trash2 size={15} />
        </button>
      )}
      <Btn className="px-3 py-1.5 text-xs" onClick={onJoin}>
        Şimdi Katıl
      </Btn>
    </div>
  );
}

function PersonRow({ p, onCall, compact }) {
  return (
    <div className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-white/5">
      <div className="relative">
        <Avatar name={p.name} seed={p.id} size={compact ? 36 : 44} />
        <StatusDot status={p.status} className="absolute -bottom-0.5 -right-0.5" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm text-white">{p.name}</div>
        <div className="truncate text-xs" style={{ color: STATUS[p.status].color }}>
          {STATUS[p.status].label}
          {!compact && <span className="text-white/40"> · {p.role}</span>}
        </div>
      </div>
      <Btn variant="subtle" className="px-3 py-1.5 text-xs" onClick={onCall} title={`${p.name} ile anında görüşme başlat`}>
        <Phone size={13} /> Hızlı Ara
      </Btn>
    </div>
  );
}

// ════════════════════════════ TAKVİM ════════════════════════════
function CalendarView({ ctx }) {
  const meetings = useStore(meetingsStore);
  const sorted = [...meetings].sort((a, b) => a.start - b.start);
  const upcoming = sorted.filter((m) => m.start + m.duration * 60000 > Date.now());
  const past = sorted.filter((m) => m.start + m.duration * 60000 <= Date.now()).reverse();
  const groups = upcoming.reduce((acc, m) => {
    const k = dayLabel(m.start);
    (acc[k] ||= []).push(m);
    return acc;
  }, {});

  const copy = async (m) => {
    if (await copyText(inviteLink(m.roomId))) toast('Davet linki kopyalandı', 'success');
  };
  const del = (m) => meetingsStore.set((list) => list.filter((x) => x.id !== m.id));

  return (
    <PageShell title="Takvim & Planlanmış Toplantılar" subtitle="Toplantılar bu tarayıcıda saklanır. Katılımcılara davet linkini gönderin." action={<Btn onClick={() => ctx.openSchedule({})}><CalendarPlus size={16} /> Yeni toplantı planla</Btn>}>
      {upcoming.length === 0 && <EmptyText>Yaklaşan toplantı yok.</EmptyText>}
      <div className="space-y-6">
        {Object.entries(groups).map(([day, list]) => (
          <section key={day}>
            <h3 className="mb-2 text-sm font-medium capitalize text-white/60">{day}</h3>
            <div className="space-y-2">
              {list.map((m) => (
                <MeetingRow key={m.id} m={m} onJoin={() => ctx.join({ roomId: m.roomId, title: m.title })} onCopy={() => copy(m)} onDelete={() => del(m)} />
              ))}
            </div>
          </section>
        ))}
        {past.length > 0 && (
          <section>
            <h3 className="mb-2 text-sm font-medium text-white/40">Geçmiş planlar</h3>
            <div className="space-y-2 opacity-60">
              {past.slice(0, 10).map((m) => (
                <MeetingRow key={m.id} m={m} onJoin={() => ctx.join({ roomId: m.roomId, title: m.title })} onDelete={() => del(m)} />
              ))}
            </div>
          </section>
        )}
      </div>
    </PageShell>
  );
}

function pad(n) {
  return String(n).padStart(2, '0');
}

function ScheduleModal({ initial, onClose }) {
  const d = new Date(Date.now() + 60 * 60000);
  d.setMinutes(d.getMinutes() < 30 ? 30 : 60, 0, 0);
  const [title, setTitle] = useState(initial.title || '');
  const [date, setDate] = useState(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`);
  const [time, setTime] = useState(`${pad(d.getHours())}:${pad(d.getMinutes())}`);
  const [duration, setDuration] = useState(30);

  const save = () => {
    const [y, mo, da] = date.split('-').map(Number);
    const [h, mi] = time.split(':').map(Number);
    const start = new Date(y, mo - 1, da, h, mi).getTime();
    if (!title.trim() || Number.isNaN(start)) return;
    const roomId = initial.roomId || sanitizeRoomId(title) + '-' + generateRoomId().slice(0, 3);
    meetingsStore.set((list) => [...list, { id: Math.random().toString(36).slice(2), title: title.trim(), start, duration: Number(duration), roomId }]);
    toast('Toplantı takvime eklendi', 'success');
    onClose();
  };

  return (
    <Modal
      title="Toplantı planla"
      onClose={onClose}
      footer={
        <>
          <Btn variant="ghost" onClick={onClose}>Vazgeç</Btn>
          <Btn onClick={save} disabled={!title.trim()}>Takvime ekle</Btn>
        </>
      }
    >
      <div className="space-y-4">
        <label className="block">
          <span className="mb-1 block text-xs text-white/50">Başlık</span>
          <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="ör. Müşteri demo toplantısı" className={inputCls} onKeyDown={(e) => e.key === 'Enter' && save()} />
        </label>
        <div className="grid grid-cols-3 gap-3">
          <label className="col-span-3 block sm:col-span-1">
            <span className="mb-1 block text-xs text-white/50">Tarih</span>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={cx(inputCls, '[color-scheme:dark]')} />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs text-white/50">Saat</span>
            <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className={cx(inputCls, '[color-scheme:dark]')} />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs text-white/50">Süre</span>
            <select value={duration} onChange={(e) => setDuration(e.target.value)} className={inputCls}>
              {[15, 30, 45, 60, 90].map((m) => (
                <option key={m} value={m}>{m} dk</option>
              ))}
            </select>
          </label>
        </div>
        {initial.roomId && (
          <p className="text-xs text-white/50">
            Oda kodu: <span className="font-mono text-meet-blue">{initial.roomId}</span>
          </p>
        )}
      </div>
    </Modal>
  );
}

function LaterLinkModal({ data, onClose, onSchedule, onStart }) {
  const [copied, setCopied] = useState(data.copied);
  return (
    <Modal
      title="Toplantı linkiniz hazır"
      onClose={onClose}
      footer={
        <>
          <Btn variant="outline" onClick={onSchedule}><CalendarPlus size={16} /> Takvime ekle</Btn>
          <Btn onClick={onStart}><Video size={16} /> Şimdi başlat</Btn>
        </>
      }
    >
      <p className="mb-3 text-sm text-white/60">Bu linki toplantıya katılmasını istediğiniz kişilerle paylaşın. Daha sonra kullanmak için kaydedin.</p>
      <div className="flex items-center gap-2 rounded-lg bg-meet-bg py-1.5 pl-3 pr-1.5">
        <span className="min-w-0 flex-1 truncate font-mono text-sm text-white/90">{data.link}</span>
        <Btn
          variant="subtle"
          className="rounded-md px-3"
          onClick={async () => {
            setCopied(await copyText(data.link));
          }}
        >
          <Copy size={14} /> {copied ? 'Kopyalandı' : 'Kopyala'}
        </Btn>
      </div>
      {copied && <p className="mt-2 text-xs text-emerald-400">✓ Link panoya kopyalandı</p>}
    </Modal>
  );
}

// ════════════════════════════ GEÇMİŞ ════════════════════════════
function HistoryView({ ctx }) {
  const history = useStore(historyStore);
  return (
    <PageShell
      title="Geçmiş görüşmeler"
      subtitle="Bu tarayıcıda katıldığınız toplantılar."
      action={
        history.length > 0 && (
          <Btn variant="outline" onClick={() => confirm('Tüm görüşme geçmişi silinsin mi?') && historyStore.set([])}>
            <Trash2 size={15} /> Geçmişi temizle
          </Btn>
        )
      }
    >
      {history.length === 0 && <EmptyText>Henüz görüşme geçmişi yok.</EmptyText>}
      <div className="overflow-hidden rounded-2xl border border-white/5">
        {history.map((h) => (
          <div key={h.id} className="flex flex-col gap-3 border-b border-white/5 bg-meet-surface p-4 last:border-0 sm:flex-row sm:items-center">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-meet-accent/15 text-meet-blue">{h.audioOnly ? <Mic size={18} /> : <Video size={18} />}</span>
            <div className="min-w-0 flex-1">
              <div className="truncate font-medium text-white">{h.title}</div>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/50">
                <span>
                  {dayLabel(h.startedAt)}, {formatTime(h.startedAt)}
                </span>
                <span>⏱ {formatDuration(h.durationSec)}</span>
                <span className="font-mono">{h.roomId}</span>
                {h.participants?.length > 0 && <span>👥 {h.participants.join(', ')}</span>}
                {h.rating > 0 && (
                  <span className="flex items-center gap-0.5 text-amber-400">
                    {Array.from({ length: h.rating }).map((_, i) => (
                      <Star key={i} size={11} fill="currentColor" />
                    ))}
                  </span>
                )}
              </div>
            </div>
            <div className="flex gap-2">
              <Btn variant="ghost" onClick={() => historyStore.set((l) => l.filter((x) => x.id !== h.id))} title="Sil">
                <Trash2 size={15} />
              </Btn>
              <Btn onClick={() => ctx.join({ roomId: h.roomId, title: h.title, audioOnly: h.audioOnly })}>
                <RotateCcw size={15} /> Tekrar Bağlan
              </Btn>
            </div>
          </div>
        ))}
      </div>
    </PageShell>
  );
}

// ════════════════════════════ KİŞİLER ════════════════════════════
function PeopleView({ ctx }) {
  const [q, setQ] = useState('');
  const list = TEAM.filter((p) => p.name.toLocaleLowerCase('tr').includes(q.toLocaleLowerCase('tr')));
  const counts = Object.keys(STATUS).map((k) => [k, TEAM.filter((p) => p.status === k).length]);
  return (
    <PageShell title="Kişiler / Ekip arkadaşları" subtitle="Hızlı Ara yeni bir oda açar ve davet linkini panonuza kopyalar.">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Kişi ara…" className={cx(inputCls, 'max-w-xs')} />
        {counts.map(([k, n]) => (
          <span key={k} className="flex items-center gap-1.5 rounded-full bg-white/5 px-3 py-1 text-xs text-white/70">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: STATUS[k].color }} /> {STATUS[k].label} · {n}
          </span>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {list.map((p) => (
          <div key={p.id} className="rounded-2xl border border-white/5 bg-meet-surface p-2">
            <PersonRow p={p} onCall={() => ctx.quickCall(p)} />
          </div>
        ))}
      </div>
    </PageShell>
  );
}

function PageShell({ title, subtitle, action, children }) {
  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-normal text-white">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-white/50">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </div>
  );
}
