import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Copy,
  Hand,
  Loader2,
  MessageSquareText,
  Mic,
  MicOff,
  MonitorUp,
  MonitorX,
  PhoneOff,
  SmilePlus,
  Users,
  Video,
  VideoOff,
  Volume2,
  WifiOff,
  X,
} from 'lucide-react';
import { RoomClient } from '../lib/room';
import {
  acquireMedia,
  acquireScreen,
  canShareScreen,
  createBlackVideoTrack,
  createSilentAudioTrack,
  describeMediaError,
  getAudioContext,
  playChime,
  stopTrack,
} from '../lib/media';
import { copyText, cx, inviteLink, setRoomInUrl } from '../lib/utils';
import VideoTile from './VideoTile';
import { RemoteAudio } from './Media';
import { ChatPanel, CopyLinkButton, PeoplePanel } from './SidePanels';

const EMOJIS = ['💖', '👍', '🎉', '👏', '😂', '😮', '😢', '🤔', '👎'];

export default function Room({ config, onLeave }) {
  const { roomId, name } = config;

  // ── Yerel medya ────────────────────────────────────────────────
  const [micTrack, setMicTrack] = useState(config.micTrack);
  const [camTrack, setCamTrack] = useState(config.camTrack);
  const [screenTrack, setScreenTrack] = useState(null);
  const [micOn, setMicOn] = useState(config.micOn);
  const [camOn, setCamOn] = useState(config.camOn);
  const [hand, setHand] = useState(false);
  const [handTs, setHandTs] = useState(0);
  const [screenTs, setScreenTs] = useState(0);

  const media = useRef({ mic: config.micTrack, cam: config.camTrack, screen: null, silent: null, black: null, camOn: config.camOn });
  media.current.mic = micTrack;
  media.current.cam = camTrack;
  media.current.screen = screenTrack;
  media.current.camOn = camOn;

  const outAudio = () => media.current.mic || (media.current.silent ||= createSilentAudioTrack());
  const outVideo = () => {
    const m = media.current;
    return m.screen || (m.camOn && m.cam) || (m.black ||= createBlackVideoTrack());
  };

  // ── Oda / ağ ──────────────────────────────────────────────────
  const clientRef = useRef(null);
  const [status, setStatus] = useState('connecting');
  const [participants, setParticipants] = useState([]);
  const [messages, setMessages] = useState([]);
  const [unread, setUnread] = useState(0);
  const [panel, setPanel] = useState(null); // 'chat' | 'people' | null
  const panelRef = useRef(panel);
  panelRef.current = panel;
  const [reactions, setReactions] = useState([]);
  const [toasts, setToasts] = useState([]);
  const [pinnedId, setPinnedId] = useState(null);
  const [copied, setCopied] = useState(false);
  const [showWelcome, setShowWelcome] = useState(true);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [showEmojiBar, setShowEmojiBar] = useState(false);
  const [now, setNow] = useState(Date.now());

  const myIdRef = useRef('local');
  const link = useMemo(() => inviteLink(roomId), [roomId]);

  const toast = useCallback((text, icon) => {
    const id = Math.random().toString(36).slice(2);
    setToasts((t) => [...t.slice(-3), { id, text, icon }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4500);
  }, []);

  const addReaction = useCallback((emoji, who) => {
    const id = Math.random().toString(36).slice(2);
    const left = 4 + Math.random() * 30;
    const drift = `${Math.round(Math.random() * 60 - 30)}px`;
    setReactions((r) => [...r.slice(-30), { id, emoji, who, left, drift }]);
    setTimeout(() => setReactions((r) => r.filter((x) => x.id !== id)), 4100);
  }, []);

  useEffect(() => {
    setRoomInUrl(roomId);
    const client = new RoomClient({
      roomId,
      name,
      localState: { mic: config.micOn, cam: config.camOn, screen: false, hand: false, screenTs: 0, handTs: 0 },
      getOutboundStream: () => new MediaStream([outAudio(), outVideo()].filter(Boolean)),
    });
    clientRef.current = client;
    myIdRef.current = client.myId;

    const offs = [
      client.on('status', setStatus),
      client.on('peers', setParticipants),
      client.on('chat', (msg) => {
        setMessages((m) => [...m, msg]);
        if (panelRef.current !== 'chat') {
          setUnread((u) => u + 1);
          toast(`${msg.name}: ${msg.text.length > 70 ? msg.text.slice(0, 70) + '…' : msg.text}`, 'chat');
        }
        playChime('message');
      }),
      client.on('reaction', ({ emoji, name: who }) => addReaction(emoji, who)),
      client.on('notice', (n) => {
        if (n.type === 'join') {
          toast(`${n.name} toplantıya katıldı`, 'join');
          playChime('join');
        } else if (n.type === 'leave') {
          toast(`${n.name} ayrıldı`, 'leave');
          playChime('leave');
        } else if (n.type === 'hand') {
          toast(`${n.name} elini kaldırdı`, 'hand');
          playChime('message');
        } else if (n.type === 'screen') {
          toast(`${n.name} ekranını paylaşıyor`, 'screen');
        }
      }),
      client.on('lower-hand', ({ by }) => {
        setHand(false);
        client.updateState({ hand: false });
        toast(`${by} elinizi indirdi`, 'hand');
      }),
    ];

    client.join().catch((err) => {
      console.error(err);
      setStatus('error');
    });

    const tick = setInterval(() => setNow(Date.now()), 15_000);
    return () => {
      offs.forEach((off) => off());
      clearInterval(tick);
      client.leave();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId, name]);

  // Tüm track'leri kapat (bileşen kaldırıldığında).
  useEffect(
    () => () => {
      const m = media.current;
      [m.mic, m.cam, m.screen, m.silent, m.black].forEach(stopTrack);
    },
    [],
  );

  const pushState = (partial) => clientRef.current?.updateState(partial);

  // ── Kontroller ────────────────────────────────────────────────
  const toggleMic = useCallback(async () => {
    getAudioContext();
    if (media.current.mic) {
      const next = !micOn;
      media.current.mic.enabled = next;
      setMicOn(next);
      pushState({ mic: next });
      return;
    }
    const r = await acquireMedia({ wantVideo: false, audioDeviceId: config.devices?.audio || undefined });
    if (!r.audioTrack) {
      toast(describeMediaError(r.audioError, 'Mikrofon'), 'error');
      return;
    }
    media.current.mic = r.audioTrack;
    setMicTrack(r.audioTrack);
    setMicOn(true);
    await clientRef.current?.replaceTrack('audio', r.audioTrack);
    pushState({ mic: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toast, micOn]);

  const toggleCam = useCallback(async () => {
    const m = media.current;
    if (m.camOn) {
      // Kamerayı gerçekten kapat (ışık söner), yerine siyah kare gönder.
      setCamOn(false);
      m.camOn = false;
      if (!m.screen) await clientRef.current?.replaceTrack('video', outVideo());
      stopTrack(m.cam);
      m.cam = null;
      setCamTrack(null);
      pushState({ cam: false });
      return;
    }
    const r = await acquireMedia({ wantAudio: false, videoDeviceId: config.devices?.video || undefined });
    if (!r.videoTrack) {
      toast(describeMediaError(r.videoError, 'Kamera'), 'error');
      return;
    }
    m.cam = r.videoTrack;
    m.camOn = true;
    setCamTrack(r.videoTrack);
    setCamOn(true);
    if (!m.screen) await clientRef.current?.replaceTrack('video', r.videoTrack);
    pushState({ cam: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toast]);

  const stopShare = useCallback(async () => {
    const m = media.current;
    if (!m.screen) return;
    const t = m.screen;
    m.screen = null;
    setScreenTrack(null);
    stopTrack(t);
    await clientRef.current?.replaceTrack('video', outVideo());
    setScreenTs(0);
    pushState({ screen: false, screenTs: 0 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startShare = useCallback(async () => {
    if (!canShareScreen()) {
      toast('Bu tarayıcı ekran paylaşımını desteklemiyor.', 'error');
      return;
    }
    let track;
    try {
      track = await acquireScreen();
    } catch (err) {
      if (err?.name !== 'NotAllowedError') toast(describeMediaError(err, 'Ekran paylaşımı'), 'error');
      return;
    }
    if (!track) return;
    const m = media.current;
    if (m.screen) stopTrack(m.screen);
    m.screen = track;
    setScreenTrack(track);
    // Tarayıcının kendi "Paylaşımı durdur" düğmesi → kameraya geri dön.
    track.addEventListener('ended', () => {
      if (media.current.screen === track) stopShare();
    });
    await clientRef.current?.replaceTrack('video', track);
    const ts = Date.now();
    setScreenTs(ts);
    setPinnedId(null);
    pushState({ screen: true, screenTs: ts });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stopShare, toast]);

  const toggleHand = useCallback(() => {
    const next = !hand;
    const ts = next ? Date.now() : 0;
    setHand(next);
    setHandTs(ts);
    pushState({ hand: next, handTs: ts });
  }, [hand]);

  const sendReaction = (emoji) => {
    clientRef.current?.sendReaction(emoji);
    addReaction(emoji, 'Siz');
  };

  const sendChat = (text) => {
    const msg = clientRef.current?.sendChat(text);
    if (msg) setMessages((m) => [...m, msg]);
  };

  const copyLink = async () => {
    const ok = await copyText(link);
    if (ok) {
      setCopied(true);
      toast('Davet linki panoya kopyalandı', 'copy');
      setTimeout(() => setCopied(false), 2500);
    }
  };

  const lowerHand = (id) => {
    if (id === myIdRef.current) {
      if (hand) toggleHand();
    } else clientRef.current?.lowerHandOf(id);
  };

  const leave = () => {
    clientRef.current?.leave();
    onLeave(); // bileşen kaldırılınca tüm track'ler durdurulur
  };

  const onAudioBlocked = useCallback(() => setAudioBlocked(true), []);

  const openPanel = (p) => {
    setPanel((cur) => (cur === p ? null : p));
    if (p === 'chat') setUnread(0);
  };

  // Klavye kısayolları (Google Meet ile aynı): Ctrl/⌘+D mikrofon, Ctrl/⌘+E kamera.
  useEffect(() => {
    const onKey = (e) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const k = e.key.toLowerCase();
      if (k === 'd') {
        e.preventDefault();
        toggleMic();
      } else if (k === 'e') {
        e.preventDefault();
        toggleCam();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggleMic, toggleCam]);

  // ── Kareler ve düzen ──────────────────────────────────────────
  const localVideoStream = useMemo(() => {
    const t = screenTrack || (camOn ? camTrack : null);
    return t ? new MediaStream([t]) : null;
  }, [screenTrack, camTrack, camOn]);
  const localAudioStream = useMemo(() => (micTrack ? new MediaStream([micTrack]) : null), [micTrack]);

  const me = {
    id: myIdRef.current,
    name,
    isLocal: true,
    connected: true,
    videoStream: localVideoStream,
    audioStream: localAudioStream,
    state: { mic: micOn && !!micTrack, cam: camOn && !!camTrack, screen: !!screenTrack, hand, handTs, screenTs },
  };
  const remotes = participants.map((p) => ({ ...p, isLocal: false, videoStream: p.stream, audioStream: p.stream }));
  const tiles = [me, ...remotes];

  // Kim spot ışığında? Önce en son ekran paylaşan uzak kişi, sonra biz, sonra sabitlenen.
  const remotePresenter = remotes.filter((p) => p.state.screen).sort((a, b) => b.state.screenTs - a.state.screenTs)[0];
  const spotlight = remotePresenter || (me.state.screen ? me : null) || tiles.find((t) => t.id === pinnedId) || null;

  useEffect(() => {
    if (pinnedId && !tiles.some((t) => t.id === pinnedId)) setPinnedId(null);
  }, [pinnedId, tiles]);

  const alone = remotes.length === 0;
  const meetingTime = new Date(now).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  const raisedCount = tiles.filter((t) => t.state.hand).length;

  const renderTile = (t, extra = {}) => (
    <VideoTile
      key={t.id}
      id={t.id}
      name={t.name}
      isLocal={t.isLocal}
      videoStream={t.videoStream}
      audioStream={t.audioStream}
      state={t.state}
      connected={t.connected}
      pinned={pinnedId === t.id}
      onPin={tiles.length > 1 && !t.state.screen ? setPinnedId : undefined}
      presenting={t.isLocal && spotlight?.id === t.id}
      {...extra}
    />
  );

  return (
    <div className="flex h-full flex-col bg-meet-bg">
      {/* Uzak sesler — videodan bağımsız, düzen değişse de kesilmez */}
      {remotes.map((p) => p.stream && <RemoteAudio key={p.id} stream={p.stream} sinkId={config.devices?.output} onBlocked={onAudioBlocked} />)}

      {(status === 'connecting' || status === 'reconnecting' || status === 'error') && (
        <div className="absolute left-1/2 top-3 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full bg-meet-surface px-4 py-2 text-sm shadow-lg">
          {status === 'error' ? <WifiOff size={16} className="text-meet-red" /> : <Loader2 size={16} className="animate-spin text-meet-blue" />}
          {status === 'connecting' ? 'Toplantıya bağlanılıyor…' : status === 'reconnecting' ? 'Bağlantı yeniden kuruluyor…' : 'Sinyal sunucusuna bağlanılamadı'}
        </div>
      )}

      {audioBlocked && (
        <button
          type="button"
          onClick={() => {
            document.querySelectorAll('audio').forEach((a) => a.play().catch(() => {}));
            getAudioContext();
            setAudioBlocked(false);
          }}
          className="absolute left-1/2 top-14 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full bg-meet-accent px-4 py-2 text-sm font-medium text-white shadow-lg"
        >
          <Volume2 size={16} /> Diğerlerini duymak için dokunun
        </button>
      )}

      <div className="flex min-h-0 flex-1">
        {/* Sahne */}
        <div className="relative min-w-0 flex-1 p-2 sm:p-3">
          {spotlight ? (
            <SpotlightLayout main={renderTile(spotlight)} others={tiles.filter((t) => t.id !== spotlight.id).map((t) => renderTile(t, { compact: true }))} />
          ) : (
            <GridLayout count={tiles.length}>{tiles.map((t) => renderTile(t))}</GridLayout>
          )}

          {/* Uçan emojiler */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            {reactions.map((r) => (
              <div key={r.id} className="reaction-float absolute bottom-4 flex flex-col items-center" style={{ left: `${r.left}%`, '--drift': r.drift }}>
                <span className="text-4xl drop-shadow-lg sm:text-5xl">{r.emoji}</span>
                <span className="mt-1 max-w-28 truncate rounded-full bg-black/60 px-2 py-0.5 text-xs text-white">{r.who}</span>
              </div>
            ))}
          </div>

          {/* Bildirimler */}
          <div className="pointer-events-none absolute bottom-4 left-4 z-20 flex max-w-[min(360px,80%)] flex-col gap-2">
            {toasts.map((t) => (
              <div key={t.id} className="pop-in rounded-lg bg-[#3c4043] px-4 py-3 text-sm text-white shadow-xl">
                {t.icon === 'hand' && <Hand size={14} className="mr-2 inline text-amber-400" />}
                {t.text}
              </div>
            ))}
          </div>

          {/* Yalnızken davet kartı */}
          {alone && showWelcome && (
            <div className="pop-in absolute bottom-4 left-4 z-10 w-[min(360px,calc(100%-2rem))] rounded-xl bg-white p-5 text-[#202124] shadow-2xl">
              <div className="flex items-start justify-between">
                <h3 className="text-lg">Toplantınız hazır</h3>
                <button type="button" onClick={() => setShowWelcome(false)} className="-mr-2 -mt-2 flex h-9 w-9 items-center justify-center rounded-full hover:bg-black/5" aria-label="Kapat">
                  <X size={18} />
                </button>
              </div>
              <p className="mb-3 mt-2 text-sm text-[#5f6368]">Bu bağlantıyı toplantıya katılmasını istediğiniz kişilerle paylaşın. Başka sekmede, bilgisayarda veya telefonda açabilirler.</p>
              <CopyLinkButton link={link} copied={copied} onCopy={copyLink} />
            </div>
          )}
        </div>

        {panel === 'chat' && <ChatPanel messages={messages} onSend={sendChat} onClose={() => setPanel(null)} />}
        {panel === 'people' && (
          <PeoplePanel me={me} participants={remotes} onClose={() => setPanel(null)} onCopyLink={copyLink} copied={copied} onLowerHand={lowerHand} />
        )}
      </div>

      {/* Alt kontrol çubuğu */}
      <footer className="relative flex h-[76px] shrink-0 items-center justify-between gap-2 px-2 sm:h-20 sm:px-5">
        <div className="hidden min-w-0 flex-1 items-center gap-3 text-[15px] text-white/90 lg:flex">
          <span>{meetingTime}</span>
          <span className="h-4 w-px bg-white/30" />
          <span className="truncate font-mono">{roomId}</span>
          <button type="button" onClick={copyLink} className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm text-meet-blue hover:bg-white/5" title="Davet linkini kopyala">
            <Copy size={15} /> {copied ? 'Kopyalandı' : 'Davet linkini kopyala'}
          </button>
        </div>

        <div className="flex flex-1 items-center justify-center gap-1.5 sm:gap-3 lg:flex-none">
          <CtrlButton active={me.state.mic} onClick={toggleMic} label={me.state.mic ? 'Mikrofonu kapat (Ctrl+D)' : 'Mikrofonu aç (Ctrl+D)'} danger={!me.state.mic}>
            {me.state.mic ? <Mic size={20} /> : <MicOff size={20} />}
          </CtrlButton>
          <CtrlButton active={me.state.cam} onClick={toggleCam} label={me.state.cam ? 'Kamerayı kapat (Ctrl+E)' : 'Kamerayı aç (Ctrl+E)'} danger={!me.state.cam}>
            {me.state.cam ? <Video size={20} /> : <VideoOff size={20} />}
          </CtrlButton>
          {canShareScreen() && (
            <CtrlButton active onClick={screenTrack ? stopShare : startShare} label={screenTrack ? 'Sunumu durdur' : 'Ekranı paylaş'} highlight={!!screenTrack}>
              {screenTrack ? <MonitorX size={20} /> : <MonitorUp size={20} />}
            </CtrlButton>
          )}
          <div className="relative">
            <CtrlButton active onClick={() => setShowEmojiBar((v) => !v)} label="Tepki gönder" highlight={showEmojiBar}>
              <SmilePlus size={20} />
            </CtrlButton>
            {showEmojiBar && (
              <div className="pop-in absolute bottom-full left-1/2 z-30 mb-3 flex -translate-x-1/2 gap-1 rounded-full bg-meet-surface p-1.5 shadow-2xl">
                {EMOJIS.map((e) => (
                  <button key={e} type="button" onClick={() => sendReaction(e)} className="flex h-10 w-10 items-center justify-center rounded-full text-2xl transition hover:scale-125 hover:bg-white/10">
                    {e}
                  </button>
                ))}
              </div>
            )}
          </div>
          <CtrlButton active onClick={toggleHand} label={hand ? 'Elini indir' : 'Elini kaldır'} highlight={hand}>
            <Hand size={20} />
          </CtrlButton>
          <button
            type="button"
            onClick={leave}
            title="Görüşmeden ayrıl"
            aria-label="Görüşmeden ayrıl"
            className="flex h-10 w-14 items-center justify-center rounded-full bg-meet-red text-white transition hover:brightness-110 sm:h-12 sm:w-[72px]"
          >
            <PhoneOff size={22} />
          </button>
          <div className="flex items-center gap-1.5 lg:hidden">
            <PanelButton onClick={() => openPanel('people')} active={panel === 'people'} label="Kişiler" badge={tiles.length} dot={raisedCount > 0}>
              <Users size={20} />
            </PanelButton>
            <PanelButton onClick={() => openPanel('chat')} active={panel === 'chat'} label="Sohbet" dot={unread > 0}>
              <MessageSquareText size={20} />
            </PanelButton>
          </div>
        </div>

        <div className="hidden flex-1 items-center justify-end gap-1 lg:flex">
          <PanelButton onClick={() => openPanel('people')} active={panel === 'people'} label="Kişiler" badge={tiles.length} dot={raisedCount > 0}>
            <Users size={22} />
          </PanelButton>
          <PanelButton onClick={() => openPanel('chat')} active={panel === 'chat'} label="Sohbet" badge={unread || undefined} dot={unread > 0}>
            <MessageSquareText size={22} />
          </PanelButton>
        </div>
      </footer>
    </div>
  );
}

function CtrlButton({ children, onClick, label, active, danger, highlight }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      aria-pressed={!!highlight || !active}
      className={cx(
        'flex h-10 w-10 items-center justify-center rounded-full transition sm:h-12 sm:w-12',
        danger ? 'bg-meet-red text-white hover:brightness-110' : highlight ? 'bg-meet-blue text-[#062e6f] hover:brightness-105' : 'bg-[#333537] text-white hover:bg-[#45474a]',
        !active && !danger && 'opacity-60',
      )}
    >
      {children}
    </button>
  );
}

function PanelButton({ children, onClick, active, label, badge, dot }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      className={cx(
        'relative flex h-10 w-10 items-center justify-center rounded-full transition sm:h-12 sm:w-12',
        active ? 'bg-meet-blue/20 text-meet-blue' : 'text-white hover:bg-white/10',
      )}
    >
      {children}
      {badge != null && (
        <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#5f6368] px-1 text-[11px] font-medium text-white">{badge}</span>
      )}
      {dot && !badge && <span className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full bg-meet-blue" />}
    </button>
  );
}

/** Sahne boyutuna göre en büyük kareleri veren ızgara. */
function GridLayout({ count, children }) {
  const ref = useRef(null);
  const [size, setSize] = useState({ w: 0, h: 0 });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const gap = 10;
  const { w: W, h: H } = size;
  let tileW = 0;
  let tileH = 0;
  if (W && H) {
    if (count === 1) {
      tileW = W;
      tileH = H;
    } else {
      const portrait = H > W;
      const aspect = portrait ? 3 / 4 : 16 / 9;
      const candidates =
        count === 2 ? [portrait ? 1 : 2] : count <= 4 ? [2] : Array.from({ length: Math.min(count, 6) }, (_, i) => i + 1);
      let best = 0;
      for (const cols of candidates) {
        const rows = Math.ceil(count / cols);
        const cw = (W - gap * (cols - 1)) / cols;
        const ch = (H - gap * (rows - 1)) / rows;
        const w = Math.min(cw, ch * aspect);
        if (w > best) {
          best = w;
          tileW = w;
          tileH = w / aspect;
        }
      }
      // 2 kişi yan yana / alt alta: boşluğu doldur.
      if (count === 2) {
        if (portrait) {
          tileW = W;
          tileH = (H - gap) / 2;
        } else {
          tileH = Math.min(H, tileH * 1.25);
        }
      }
    }
  }

  return (
    <div ref={ref} className="h-full w-full overflow-auto">
      {W > 0 && (
        <div className="flex min-h-full flex-wrap content-center items-center justify-center" style={{ gap }}>
          {Array.isArray(children) &&
            children.map((child) => (
              <div key={child.key} style={{ width: tileW, height: tileH }} className="shrink-0">
                {child}
              </div>
            ))}
        </div>
      )}
    </div>
  );
}

function SpotlightLayout({ main, others }) {
  return (
    <div className="flex h-full w-full flex-col gap-2 md:flex-row md:gap-3">
      <div className="min-h-0 min-w-0 flex-1">{main}</div>
      {others.length > 0 && (
        <div className="thin-scroll flex h-28 shrink-0 gap-2 overflow-x-auto md:h-full md:w-[260px] md:flex-col md:overflow-y-auto md:overflow-x-hidden">
          {others.map((t) => (
            <div key={t.key} className="aspect-video h-full shrink-0 md:h-auto md:w-full">
              {t}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
