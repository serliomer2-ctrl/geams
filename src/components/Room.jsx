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
  NotebookPen,
  Presentation,
  CircleDot,
  Square,
  PhoneOff,
  Radio,
  Settings,
  SmilePlus,
  Users,
  Video,
  VideoOff,
  Volume2,
  WifiOff,
  X,
} from 'lucide-react';
import { MAX_FILE, RoomClient } from '../lib/room';
import { WhiteboardModel } from '../lib/whiteboard';
import { MeetingRecorder, canRecord } from '../lib/recorder';
import { useConnectionStats } from '../lib/netStats';
import Whiteboard from './Whiteboard';
import { acquireScreen, canShareScreen, createBlackVideoTrack, createSilentAudioTrack, describeMediaError, getAudioContext, playChime, stopTrack } from '../lib/media';
import { localMedia, useLocalMedia } from '../lib/localMedia';
import { addHistory, settingsStore, useStore } from '../lib/store';
import { copyText, cx, inviteLink, setRoomInUrl } from '../lib/utils';
import VideoTile from './VideoTile';
import { RemoteAudio } from './Media';
import { ChatPanel, CopyLinkButton, NotesPanel, PeoplePanel, formatBytes } from './SidePanels';
import SettingsModal from './SettingsModal';

const EMOJIS = ['💖', '👍', '🎉', '👏', '😂', '😮', '😢', '🤔', '👎'];

export default function Room({ config, onLeave }) {
  const { roomId, name, title, audioOnly } = config;
  const lm = useLocalMedia();
  const settings = useStore(settingsStore);

  // ── Yerel durum ────────────────────────────────────────────────
  const [screenTrack, setScreenTrack] = useState(null);
  const [hand, setHand] = useState(false);
  const [handTs, setHandTs] = useState(0);
  const [screenTs, setScreenTs] = useState(0);

  const media = useRef({ screen: null, silent: null, black: null, sentAudio: null, sentVideo: null });
  const lmRef = useRef(lm);
  lmRef.current = lm;
  media.current.screen = screenTrack;

  const outAudio = () => lmRef.current.micTrack || (media.current.silent ||= createSilentAudioTrack());
  const outVideo = () => {
    const m = media.current;
    const l = lmRef.current;
    return m.screen || (l.camOn && l.videoTrack) || (m.black ||= createBlackVideoTrack());
  };

  // ── Oda / ağ ──────────────────────────────────────────────────
  const clientRef = useRef(null);
  const [status, setStatus] = useState('connecting');
  const [participants, setParticipants] = useState([]);
  const [messages, setMessages] = useState([]);
  const [notes, setNotes] = useState('');
  const [unread, setUnread] = useState(0);
  const [panel, setPanel] = useState(null); // 'chat' | 'people' | 'notes' | null
  const panelRef = useRef(panel);
  panelRef.current = panel;
  const [reactions, setReactions] = useState([]);
  const [toasts, setToasts] = useState([]);
  const [pinnedId, setPinnedId] = useState(null);
  const [copied, setCopied] = useState(false);
  const [showWelcome, setShowWelcome] = useState(true);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [showEmojiBar, setShowEmojiBar] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [wbOpen, setWbOpen] = useState(false);
  const wbOpenRef = useRef(false);
  wbOpenRef.current = wbOpen;
  const wbModel = useMemo(() => new WhiteboardModel(), []);
  const [recording, setRecording] = useState(null); // { startedAt }
  const recorderRef = useRef(null);

  const startedAt = useRef(Date.now());
  const seenNames = useRef(new Map()); // peerId → isim (özet için)
  const myIdRef = useRef('local');
  const link = useMemo(() => inviteLink(roomId, { audioOnly }), [roomId, audioOnly]);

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

  // Kamera donanımını aç; sesli odada kamerayı (tercihi bozmadan) kapat.
  useEffect(() => {
    const prevCam = settingsStore.get().camOn;
    localMedia.setVideoActive(true);
    if (audioOnly) localMedia.setCamOn(false, { remember: false });
    return () => {
      if (audioOnly && prevCam) localMedia.setCamOn(true, { remember: false });
    };
  }, [audioOnly]);

  useEffect(() => {
    setRoomInUrl(roomId, { audioOnly });
    const l = lmRef.current;
    const client = new RoomClient({
      roomId,
      name,
      localState: { mic: l.micOn && !!l.micTrack, cam: !audioOnly && l.camOn && !!l.videoTrack, screen: false, hand: false, screenTs: 0, handTs: 0 },
      getOutboundStream: () => {
        const a = outAudio();
        const v = outVideo();
        media.current.sentAudio = a;
        media.current.sentVideo = v;
        return new MediaStream([a, v].filter(Boolean));
      },
    });
    clientRef.current = client;
    myIdRef.current = client.myId;

    const offs = [
      client.on('status', setStatus),
      client.on('peers', (list) => {
        setParticipants(list);
        list.forEach((p) => p.name && p.name !== 'Katılımcı' && seenNames.current.set(p.id, p.name));
      }),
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
        } else if (n.type === 'rec') {
          toast(`🔴 ${n.name} toplantıyı kaydetmeye başladı`, 'rec');
        }
      }),
      client.on('data', ({ name: who, msg }) => {
        if (msg?.type !== 'wb') return;
        if (msg.op === 'open') {
          if (!wbOpenRef.current) {
            setWbOpen(true);
            if (!msg.quiet) toast(`${who} beyaz tahtayı paylaştı`, 'screen');
          }
          return;
        }
        wbModel.apply(msg);
      }),
      client.on('peer-ready', (id) => {
        // Yeni katılana mevcut tahtayı gönder
        if (wbModel.strokes.length) client.sendTo(id, { type: 'wb', op: 'sync', strokes: wbModel.serialize() });
        if (wbOpenRef.current) client.sendTo(id, { type: 'wb', op: 'open', quiet: true });
      }),
      client.on('file', (e) => {
        if (e.phase === 'start') {
          const msg = {
            id: `f-${e.from}-${e.id}`,
            from: e.from,
            name: e.fromName,
            ts: e.ts,
            mine: false,
            text: `📎 ${e.name} (${formatBytes(e.size)})`,
            file: { name: e.name, size: e.size, mime: e.mime, progress: 0, done: false, url: null },
          };
          setMessages((m) => [...m, msg]);
          if (panelRef.current !== 'chat') {
            setUnread((u) => u + 1);
            toast(`${e.fromName} bir dosya gönderiyor: ${e.name}`, 'chat');
          }
          playChime('message');
        } else {
          const key = `f-${e.from}-${e.id}`;
          setMessages((list) =>
            list.map((m) => {
              if (m.id !== key) return m;
              if (e.phase === 'progress') return { ...m, file: { ...m.file, progress: e.progress } };
              return { ...m, file: { ...m.file, progress: 1, done: true, error: !e.complete, url: URL.createObjectURL(e.blob) } };
            }),
          );
        }
      }),
      client.on('lower-hand', ({ by }) => {
        setHand(false);
        setHandTs(0);
        client.updateState({ hand: false, handTs: 0 });
        toast(`${by} elinizi indirdi`, 'hand');
      }),
    ];

    client.join().catch((err) => {
      console.error(err);
      setStatus('error');
    });

    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      offs.forEach((off) => off());
      clearInterval(tick);
      client.leave();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId, name]);

  // Bileşen kaldırılınca yalnızca odaya özel track'leri kapat (kamera/mikrofon
  // uygulama genelinde yaşar ve ana menüdeki Green Room'a geri döner).
  useEffect(
    () => () => {
      const m = media.current;
      [m.screen, m.silent, m.black].forEach(stopTrack);
      recorderRef.current?.stop();
    },
    [],
  );

  // Giden track'ler değiştiyse (kamera aç/kapa, arka plan efekti, cihaz, kalite,
  // ekran paylaşımı) tüm bağlantılarda RTCRtpSender.replaceTrack() uygula.
  useEffect(() => {
    const c = clientRef.current;
    if (!c) return;
    const a = outAudio();
    const v = outVideo();
    if (a !== media.current.sentAudio) {
      media.current.sentAudio = a;
      c.replaceTrack('audio', a);
    }
    if (v !== media.current.sentVideo) {
      media.current.sentVideo = v;
      c.replaceTrack('video', v);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lm.micTrack, lm.videoTrack, lm.camOn, screenTrack]);

  const micLive = lm.micOn && !!lm.micTrack;
  const camLive = !audioOnly && lm.camOn && !!lm.videoTrack;
  useEffect(() => {
    clientRef.current?.updateState({ mic: micLive, cam: camLive });
  }, [micLive, camLive]);

  // ── Kontroller ────────────────────────────────────────────────
  const toggleMic = useCallback(async () => {
    getAudioContext();
    const ok = await localMedia.setMicOn(!lmRef.current.micOn);
    if (!ok) toast(describeMediaError(lmRef.current.audioError, 'Mikrofon'), 'error');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toast]);

  const toggleCam = useCallback(async () => {
    if (audioOnly) {
      toast('Sesli odada kamera devre dışı', 'error');
      return;
    }
    const ok = await localMedia.setCamOn(!lmRef.current.camOn);
    if (!ok) toast(describeMediaError(lmRef.current.videoError, 'Kamera'), 'error');
  }, [audioOnly, toast]);

  const stopShare = useCallback(() => {
    const t = media.current.screen;
    if (!t) return;
    media.current.screen = null;
    setScreenTrack(null);
    stopTrack(t);
    setScreenTs(0);
    clientRef.current?.updateState({ screen: false, screenTs: 0 });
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
    if (media.current.screen) stopTrack(media.current.screen);
    media.current.screen = track;
    setScreenTrack(track);
    // Tarayıcının kendi "Paylaşımı durdur" düğmesi → kameraya otomatik geri dön.
    track.addEventListener('ended', () => {
      if (media.current.screen === track) stopShare();
    });
    const ts = Date.now();
    setScreenTs(ts);
    setPinnedId(null);
    clientRef.current?.updateState({ screen: true, screenTs: ts });
  }, [stopShare, toast]);

  const toggleHand = useCallback(() => {
    const next = !hand;
    const ts = next ? Date.now() : 0;
    setHand(next);
    setHandTs(ts);
    clientRef.current?.updateState({ hand: next, handTs: ts });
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
    if (await copyText(link)) {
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

  // ── Beyaz tahta ──
  const wbSend = useCallback((op) => clientRef.current?.broadcast({ type: 'wb', ...op }), []);
  const toggleWhiteboard = useCallback(() => {
    const open = !wbOpenRef.current;
    if (open) clientRef.current?.broadcast({ type: 'wb', op: 'open' });
    setWbOpen(open);
  }, []);

  // ── P2P dosya paylaşımı ──
  const sendFiles = async (files) => {
    for (const file of files) {
      if (file.size > MAX_FILE) {
        toast(`${file.name} çok büyük (en fazla ${formatBytes(MAX_FILE)})`, 'error');
        continue;
      }
      const id = `mine-${Math.random().toString(36).slice(2)}`;
      const url = URL.createObjectURL(file);
      const hasPeers = participants.some((p) => p.connected);
      setMessages((m) => [
        ...m,
        { id, from: myIdRef.current, name, ts: Date.now(), mine: true, text: `📎 ${file.name} (${formatBytes(file.size)})`, file: { name: file.name, size: file.size, mime: file.type, progress: hasPeers ? 0 : 1, done: !hasPeers, url } },
      ]);
      const update = (patch) => setMessages((list) => list.map((m) => (m.id === id ? { ...m, file: { ...m.file, ...patch } } : m)));
      let last = 0;
      await clientRef.current?.sendFile(file, (pr) => {
        if (pr - last > 0.02 || pr === 1) {
          last = pr;
          update({ progress: pr });
        }
      });
      update({ progress: 1, done: true });
    }
  };

  // ── Toplantı kaydı ──
  const toggleRecord = useCallback(async () => {
    if (recorderRef.current) {
      recorderRef.current.stop();
      return;
    }
    if (!canRecord()) {
      toast('Bu tarayıcı toplantı kaydını desteklemiyor (masaüstü Chrome / Edge / Firefox gerekir).', 'error');
      return;
    }
    const rec = new MeetingRecorder({
      onStop: ({ size }) => {
        recorderRef.current = null;
        setRecording(null);
        clientRef.current?.updateState({ rec: false });
        toast(size ? 'Kayıt durduruldu — toplanti-kaydi.webm indiriliyor' : 'Kayıt boş olduğu için indirilmedi', size ? 'copy' : 'error');
      },
    });
    try {
      await rec.start();
    } catch (err) {
      if (err?.name !== 'NotAllowedError') toast(describeMediaError(err, 'Kayıt'), 'error');
      return;
    }
    recorderRef.current = rec;
    setRecording({ startedAt: Date.now() });
    clientRef.current?.updateState({ rec: true });
    toast('Kayıt başladı', 'rec');
  }, [toast]);

  const leave = () => {
    const endedAt = Date.now();
    const durationSec = Math.round((endedAt - startedAt.current) / 1000);
    const others = [...new Set(seenNames.current.values())];
    const historyId = Math.random().toString(36).slice(2);
    addHistory({ id: historyId, roomId, title, audioOnly, startedAt: startedAt.current, endedAt, durationSec, participants: others, rating: 0 });
    clientRef.current?.leave();
    onLeave({ historyId, roomId, title, audioOnly, me: name, participants: others, startedAt: startedAt.current, endedAt, durationSec, messages, notes });
  };

  const onAudioBlocked = useCallback(() => setAudioBlocked(true), []);

  const openPanel = (p) => {
    setPanel((cur) => (cur === p ? null : p));
    if (p === 'chat') setUnread(0);
  };

  // Komut paletinden (Ctrl+K) gelen toplantı komutları
  const cmdRef = useRef({});
  useEffect(() => {
    const onCmd = (e) => cmdRef.current[e.detail?.name]?.();
    window.addEventListener('geams:command', onCmd);
    return () => window.removeEventListener('geams:command', onCmd);
  }, []);

  // Klavye kısayolları: Ctrl/⌘+D mikrofon, Ctrl/⌘+E kamera.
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
    const t = screenTrack || (camLive ? lm.videoTrack : null);
    return t ? new MediaStream([t]) : null;
  }, [screenTrack, camLive, lm.videoTrack]);
  const localAudioStream = useMemo(() => (lm.micTrack ? new MediaStream([lm.micTrack]) : null), [lm.micTrack]);

  const me = {
    id: myIdRef.current,
    name,
    isLocal: true,
    connected: true,
    videoStream: localVideoStream,
    audioStream: localAudioStream,
    state: { mic: micLive, cam: camLive, screen: !!screenTrack, hand, handTs, screenTs },
  };
  const remotes = participants.map((p) => ({ ...p, isLocal: false, videoStream: p.stream, audioStream: p.stream }));
  const tiles = [me, ...remotes];

  const remotePresenter = remotes.filter((p) => p.state.screen).sort((a, b) => b.state.screenTs - a.state.screenTs)[0];
  const spotlight = remotePresenter || (me.state.screen ? me : null) || tiles.find((t) => t.id === pinnedId) || null;

  useEffect(() => {
    if (pinnedId && !tiles.some((t) => t.id === pinnedId)) setPinnedId(null);
  }, [pinnedId, tiles]);

  // Kayıttaki ses kaynaklarını güncel tut
  const audioKey = [localAudioStream?.id, ...remotes.map((p) => p.stream?.id)].join(',');
  useEffect(() => {
    recorderRef.current?.setAudioStreams([localAudioStream, ...remotes.map((p) => p.stream)]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audioKey, recording]);

  const net = useConnectionStats(clientRef, remotes.filter((p) => p.connected).map((p) => p.id));

  const alone = remotes.length === 0;
  const elapsed = Math.floor((now - startedAt.current) / 1000);
  const elapsedStr = `${String(Math.floor(elapsed / 60)).padStart(2, '0')}:${String(elapsed % 60).padStart(2, '0')}`;
  const recSec = recording ? Math.max(0, Math.floor((now - recording.startedAt) / 1000)) : 0;
  const recStr = `${String(Math.floor(recSec / 60)).padStart(2, '0')}:${String(recSec % 60).padStart(2, '0')}`;
  me.state.rec = !!recording;
  cmdRef.current = {
    mic: toggleMic,
    cam: toggleCam,
    share: () => (screenTrack ? stopShare() : startShare()),
    hand: toggleHand,
    whiteboard: toggleWhiteboard,
    record: toggleRecord,
    chat: () => openPanel('chat'),
    people: () => openPanel('people'),
    notes: () => openPanel('notes'),
    copyLink,
    leave,
  };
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
      net={t.isLocal ? undefined : net[t.id]}
      {...extra}
    />
  );

  return (
    <div className="flex h-full flex-col bg-meet-bg">
      {remotes.map((p) => p.stream && <RemoteAudio key={p.id} stream={p.stream} sinkId={settings.devices.output} onBlocked={onAudioBlocked} />)}

      {(status === 'connecting' || status === 'reconnecting' || status === 'error') && (
        <div className="absolute left-1/2 top-3 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full bg-meet-surface px-4 py-2 text-sm shadow-lg">
          {status === 'error' ? <WifiOff size={16} className="text-meet-red" /> : <Loader2 size={16} className="animate-spin text-meet-blue" />}
          {status === 'connecting' ? 'Toplantıya bağlanılıyor…' : status === 'reconnecting' ? 'Bağlantı yeniden kuruluyor…' : 'Sinyal sunucusuna bağlanılamadı'}
        </div>
      )}

      {recording && (
        <div className="absolute left-1/2 top-3 z-30 flex -translate-x-1/2 items-center gap-3 rounded-full bg-[#2a0f0d]/95 py-1.5 pl-3 pr-1.5 text-sm text-white shadow-lg ring-1 ring-meet-red/60">
          <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-meet-red shadow-[0_0_10px_2px_rgba(234,67,53,0.8)]" />
          <span className="font-semibold tracking-wider text-meet-red">REC</span>
          <span className="font-mono tabular-nums">{recStr}</span>
          <button type="button" onClick={toggleRecord} className="flex items-center gap-1 rounded-full bg-white/10 px-3 py-1 text-xs hover:bg-white/20">
            <Square size={11} fill="currentColor" /> Durdur
          </button>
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
        <div className="relative min-w-0 flex-1 p-2 sm:p-3">
          {wbOpen ? (
            <SpotlightLayout main={<Whiteboard model={wbModel} send={wbSend} onClose={() => setWbOpen(false)} />} others={tiles.map((t) => renderTile(t, { compact: true }))} />
          ) : spotlight ? (
            <SpotlightLayout main={renderTile(spotlight)} others={tiles.filter((t) => t.id !== spotlight.id).map((t) => renderTile(t, { compact: true }))} />
          ) : (
            <GridLayout count={tiles.length}>{tiles.map((t) => renderTile(t))}</GridLayout>
          )}

          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            {reactions.map((r) => (
              <div key={r.id} className="reaction-float absolute bottom-4 flex flex-col items-center" style={{ left: `${r.left}%`, '--drift': r.drift }}>
                <span className="text-4xl drop-shadow-lg sm:text-5xl">{r.emoji}</span>
                <span className="mt-1 max-w-28 truncate rounded-full bg-black/60 px-2 py-0.5 text-xs text-white">{r.who}</span>
              </div>
            ))}
          </div>

          <div className="pointer-events-none absolute bottom-4 left-4 z-20 flex max-w-[min(360px,80%)] flex-col gap-2">
            {toasts.map((t) => (
              <div key={t.id} className="pop-in rounded-lg bg-[#3c4043] px-4 py-3 text-sm text-white shadow-xl">
                {t.icon === 'hand' && <Hand size={14} className="mr-2 inline text-amber-400" />}
                {t.text}
              </div>
            ))}
          </div>

          {alone && showWelcome && (
            <div className="pop-in absolute bottom-4 left-4 z-10 w-[min(360px,calc(100%-2rem))] rounded-xl bg-white p-5 text-[#202124] shadow-2xl">
              <div className="flex items-start justify-between">
                <h3 className="text-lg">{audioOnly ? 'Sesli odanız hazır' : 'Toplantınız hazır'}</h3>
                <button type="button" onClick={() => setShowWelcome(false)} className="-mr-2 -mt-2 flex h-9 w-9 items-center justify-center rounded-full hover:bg-black/5" aria-label="Kapat">
                  <X size={18} />
                </button>
              </div>
              <p className="mb-3 mt-2 text-sm text-[#5f6368]">Bu bağlantıyı katılmasını istediğiniz kişilerle paylaşın. Başka sekmede, bilgisayarda veya telefonda açabilirler.</p>
              <CopyLinkButton link={link} copied={copied} onCopy={copyLink} />
            </div>
          )}
        </div>

        {panel === 'chat' && <ChatPanel messages={messages} onSend={sendChat} onSendFiles={sendFiles} onClose={() => setPanel(null)} />}
        {panel === 'people' && <PeoplePanel me={me} participants={remotes} onClose={() => setPanel(null)} onCopyLink={copyLink} copied={copied} onLowerHand={lowerHand} />}
        {panel === 'notes' && <NotesPanel notes={notes} onChange={setNotes} onClose={() => setPanel(null)} />}
      </div>

      <footer className="relative flex h-[76px] shrink-0 items-center justify-between gap-2 px-2 sm:h-20 sm:px-5">
        <div className="hidden min-w-0 flex-1 items-center gap-3 text-[15px] text-white/90 lg:flex">
          <span className="font-mono tabular-nums text-white/70">{elapsedStr}</span>
          <span className="h-4 w-px bg-white/30" />
          <span className="truncate">{title}</span>
          {audioOnly && (
            <span className="flex shrink-0 items-center gap-1 rounded-full bg-meet-accent/20 px-2 py-0.5 text-xs text-meet-blue">
              <Radio size={12} /> Sesli oda · HD ses
            </span>
          )}
          <button type="button" onClick={copyLink} className="flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-sm text-meet-blue hover:bg-white/5" title={link}>
            <Copy size={15} /> {copied ? 'Kopyalandı' : 'Davet linkini kopyala'}
          </button>
        </div>

        <div className="flex flex-1 items-center justify-center gap-1.5 sm:gap-3 lg:flex-none">
          <CtrlButton active={micLive} onClick={toggleMic} label={micLive ? 'Mikrofonu kapat (Ctrl+D)' : 'Mikrofonu aç (Ctrl+D)'} danger={!micLive}>
            {micLive ? <Mic size={20} /> : <MicOff size={20} />}
          </CtrlButton>
          <CtrlButton active={camLive} onClick={toggleCam} label={audioOnly ? 'Sesli odada kamera kapalı' : camLive ? 'Kamerayı kapat (Ctrl+E)' : 'Kamerayı aç (Ctrl+E)'} danger={!camLive && !audioOnly} disabled={audioOnly}>
            {camLive ? <Video size={20} /> : <VideoOff size={20} />}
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
          <CtrlButton active onClick={toggleWhiteboard} label={wbOpen ? 'Beyaz tahtayı kapat' : 'Beyaz Tahta (Whiteboard)'} highlight={wbOpen}>
            <Presentation size={20} />
          </CtrlButton>
          {canRecord() && (
            <CtrlButton active onClick={toggleRecord} label={recording ? 'Kaydı durdur' : 'Kaydet (REC)'} danger={!!recording}>
              <CircleDot size={20} className={recording ? 'animate-pulse' : ''} />
            </CtrlButton>
          )}
          <button
            type="button"
            onClick={leave}
            title="Görüşmeden ayrıl"
            aria-label="Görüşmeden ayrıl"
            className="flex h-10 w-14 items-center justify-center rounded-full bg-meet-red text-white transition hover:brightness-110 sm:h-12 sm:w-[72px]"
          >
            <PhoneOff size={22} />
          </button>
          <div className="flex items-center gap-1 lg:hidden">
            <PanelButton onClick={() => openPanel('people')} active={panel === 'people'} label="Kişiler" badge={tiles.length} dot={raisedCount > 0}>
              <Users size={20} />
            </PanelButton>
            <PanelButton onClick={() => openPanel('chat')} active={panel === 'chat'} label="Sohbet" dot={unread > 0}>
              <MessageSquareText size={20} />
            </PanelButton>
          </div>
        </div>

        <div className="hidden flex-1 items-center justify-end gap-1 lg:flex">
          <PanelButton onClick={() => openPanel('notes')} active={panel === 'notes'} label="Notlar" dot={!!notes.trim()}>
            <NotebookPen size={21} />
          </PanelButton>
          <PanelButton onClick={() => openPanel('people')} active={panel === 'people'} label="Kişiler" badge={tiles.length} dot={raisedCount > 0}>
            <Users size={22} />
          </PanelButton>
          <PanelButton onClick={() => openPanel('chat')} active={panel === 'chat'} label="Sohbet" badge={unread || undefined} dot={unread > 0}>
            <MessageSquareText size={22} />
          </PanelButton>
          <PanelButton onClick={() => setShowSettings(true)} label="Ayarlar">
            <Settings size={21} />
          </PanelButton>
        </div>
      </footer>

      {showSettings && <SettingsModal onClose={() => setShowSettings(false)} showBackground={!audioOnly} />}
    </div>
  );
}

function CtrlButton({ children, onClick, label, active, danger, highlight, disabled }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      aria-pressed={!!highlight || !active}
      aria-disabled={disabled}
      className={cx(
        'flex h-10 w-10 items-center justify-center rounded-full transition sm:h-12 sm:w-12',
        danger ? 'bg-meet-red text-white hover:brightness-110' : highlight ? 'bg-meet-blue text-[#0b1020] hover:brightness-105' : 'bg-[#333537] text-white hover:bg-[#45474a]',
        !active && !danger && 'opacity-60',
        disabled && 'cursor-not-allowed opacity-40',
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
      className={cx('relative flex h-10 w-10 items-center justify-center rounded-full transition sm:h-12 sm:w-12', active ? 'bg-meet-blue/20 text-meet-blue' : 'text-white hover:bg-white/10')}
    >
      {children}
      {badge != null && <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#5f6368] px-1 text-[11px] font-medium text-white">{badge}</span>}
      {dot && !badge && <span className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full bg-meet-blue" />}
    </button>
  );
}

/** Sahne boyutuna göre en büyük kareleri veren ızgara (1 → tam ekran, 2 → yan yana, 3-4 → 2x2). */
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
      const candidates = count === 2 ? [portrait ? 1 : 2] : count <= 4 ? [2] : Array.from({ length: Math.min(count, 6) }, (_, i) => i + 1);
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
