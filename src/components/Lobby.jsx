import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Keyboard, Mic, MicOff, Settings2, ShieldCheck, Video, VideoOff, VideoIcon } from 'lucide-react';
import { acquireMedia, describeMediaError, getAudioContext, isSecureMediaContext, listDevices, stopTrack } from '../lib/media';
import { useAudioLevel } from '../lib/audioLevel';
import { generateRoomId, sanitizeRoomId } from '../lib/room';
import { cx, loadName, parseRoomInput, saveName } from '../lib/utils';
import { Avatar, StreamVideo } from './Media';

function VuMeter({ meterRef, active }) {
  // --level CSS değişkeni audioLevel döngüsünden doğrudan yazılır (render yok).
  return (
    <div ref={meterRef} className="flex h-5 items-end gap-[3px]" style={{ '--level': 0 }} aria-label="Mikrofon ses seviyesi">
      {Array.from({ length: 12 }).map((_, i) => (
        <span
          key={i}
          className={cx('w-[5px] rounded-full transition-[background-color] duration-75', active ? 'bg-meet-blue' : 'bg-white/30')}
          style={{
            height: `${30 + (i % 4) * 15 + 10}%`,
            opacity: `clamp(0.18, calc((var(--level) * 12 - ${i}) * 1), 1)`,
          }}
        />
      ))}
    </div>
  );
}

function RoundToggle({ on, onClick, iconOn: IconOn, iconOff: IconOff, label, disabled }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className={cx(
        'flex h-14 w-14 items-center justify-center rounded-full border transition',
        on ? 'border-white/60 bg-transparent text-white hover:bg-white/10' : 'border-meet-red bg-meet-red text-white hover:brightness-110',
        disabled && 'cursor-not-allowed opacity-50',
      )}
    >
      {on ? <IconOn size={22} /> : <IconOff size={22} />}
    </button>
  );
}

export default function Lobby({ initialRoom, onJoin, notice }) {
  const [name, setName] = useState(loadName);
  const [code, setCode] = useState('');
  const [micTrack, setMicTrack] = useState(null);
  const [camTrack, setCamTrack] = useState(null);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [loading, setLoading] = useState(true);
  const [errors, setErrors] = useState({ audio: null, video: null });
  const [devices, setDevices] = useState({ audioInputs: [], videoInputs: [], audioOutputs: [] });
  const [sel, setSel] = useState({ audio: '', video: '', output: '' });
  const [showSettings, setShowSettings] = useState(false);
  const meterRef = useRef(null);
  const tracksRef = useRef({ mic: null, cam: null });
  const handedOff = useRef(false);

  tracksRef.current = { mic: micTrack, cam: camTrack };

  // İlk açılışta kamera + mikrofon iste.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const r = await acquireMedia();
      if (cancelled) {
        stopTrack(r.audioTrack);
        stopTrack(r.videoTrack);
        return;
      }
      setMicTrack(r.audioTrack);
      setCamTrack(r.videoTrack);
      setCamOn(!!r.videoTrack);
      setMicOn(!!r.audioTrack);
      setErrors({ audio: r.audioTrack ? null : r.audioError, video: r.videoTrack ? null : r.videoError });
      setSel((s) => ({
        ...s,
        audio: r.audioTrack?.getSettings().deviceId || '',
        video: r.videoTrack?.getSettings().deviceId || '',
      }));
      setLoading(false);
      setDevices(await listDevices().catch(() => devices));
    })();
    const onChange = () => listDevices().then(setDevices).catch(() => {});
    navigator.mediaDevices?.addEventListener?.('devicechange', onChange);
    return () => {
      cancelled = true;
      navigator.mediaDevices?.removeEventListener?.('devicechange', onChange);
      // Toplantıya devredilmediyse track'leri kapat.
      if (!handedOff.current) {
        stopTrack(tracksRef.current.mic);
        stopTrack(tracksRef.current.cam);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (micTrack) micTrack.enabled = micOn;
  }, [micTrack, micOn]);

  const previewStream = useMemo(() => (camTrack ? new MediaStream([camTrack]) : null), [camTrack]);
  const micStream = useMemo(() => (micTrack ? new MediaStream([micTrack]) : null), [micTrack]);
  const speaking = useAudioLevel(micStream, { meterRef, enabled: micOn });

  const toggleCam = async () => {
    getAudioContext();
    if (camOn) {
      stopTrack(camTrack);
      setCamTrack(null);
      setCamOn(false);
      return;
    }
    const r = await acquireMedia({ wantAudio: false, videoDeviceId: sel.video || undefined });
    if (r.videoTrack) {
      setCamTrack(r.videoTrack);
      setCamOn(true);
      setErrors((e) => ({ ...e, video: null }));
    } else {
      setErrors((e) => ({ ...e, video: r.videoError }));
    }
  };

  const toggleMic = async () => {
    getAudioContext();
    if (micTrack) {
      setMicOn((v) => !v);
      return;
    }
    const r = await acquireMedia({ wantVideo: false, audioDeviceId: sel.audio || undefined });
    if (r.audioTrack) {
      setMicTrack(r.audioTrack);
      setMicOn(true);
      setErrors((e) => ({ ...e, audio: null }));
      listDevices().then(setDevices).catch(() => {});
    } else {
      setErrors((e) => ({ ...e, audio: r.audioError }));
    }
  };

  const changeDevice = async (kind, deviceId) => {
    setSel((s) => ({ ...s, [kind]: deviceId }));
    if (kind === 'output') return;
    if (kind === 'audio') {
      const r = await acquireMedia({ wantVideo: false, audioDeviceId: deviceId });
      if (r.audioTrack) {
        stopTrack(micTrack);
        setMicTrack(r.audioTrack);
      }
    } else if (kind === 'video' && camOn) {
      stopTrack(camTrack);
      const r = await acquireMedia({ wantAudio: false, videoDeviceId: deviceId });
      setCamTrack(r.videoTrack);
      if (!r.videoTrack) setCamOn(false);
    }
  };

  const trimmedName = name.trim();
  const roomFromUrl = sanitizeRoomId(initialRoom);

  const join = (roomId) => {
    if (!trimmedName) return;
    getAudioContext(); // kullanıcı etkileşimiyle AudioContext'i başlat
    saveName(trimmedName);
    handedOff.current = true;
    onJoin({
      roomId,
      name: trimmedName,
      micTrack,
      camTrack: camOn ? camTrack : null,
      micOn: !!micTrack && micOn,
      camOn: !!camTrack && camOn,
      devices: sel,
    });
  };

  const joinWithCode = (e) => {
    e.preventDefault();
    const id = sanitizeRoomId(parseRoomInput(code));
    if (id) join(id);
  };

  const insecure = !isSecureMediaContext();
  const errorMsgs = [errors.video && describeMediaError(errors.video, 'Kamera'), errors.audio && describeMediaError(errors.audio, 'Mikrofon')].filter(Boolean);
  const uniqueErrors = [...new Set(errorMsgs)];

  return (
    <div className="flex min-h-full flex-col">
      <header className="flex items-center justify-between px-4 py-3 sm:px-6">
        <div className="flex items-center gap-2 text-lg font-medium text-white/90">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-meet-accent">
            <VideoIcon size={20} className="text-white" />
          </span>
          Geams <span className="text-white/50">Meet</span>
        </div>
        <div className="hidden items-center gap-2 text-sm text-white/50 sm:flex">
          <ShieldCheck size={16} /> Uçtan uca şifreli P2P (WebRTC)
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col items-center justify-center gap-8 px-4 pb-10 lg:flex-row lg:gap-12">
        {/* Önizleme */}
        <section className="w-full max-w-[740px] flex-[1.4]">
          <div className={cx('relative aspect-video w-full overflow-hidden rounded-xl bg-meet-surface shadow-2xl transition-shadow', speaking && 'speaking-ring')}>
            {previewStream && camOn ? (
              <StreamVideo stream={previewStream} mirror />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-[#202124] pb-16 sm:pb-10">
                {loading ? (
                  <span className="text-white/70">Kamera başlatılıyor…</span>
                ) : (
                  <>
                    <Avatar name={trimmedName || 'Sen'} size={96} speaking={speaking} />
                    <span className="hidden text-sm text-white/60 sm:block">{camTrack || errors.video == null ? 'Kamera kapalı' : 'Kamera kullanılamıyor — sesli katılım'}</span>
                  </>
                )}
              </div>
            )}

            <div className="absolute left-4 top-3 rounded-md bg-black/40 px-2 py-1 text-sm text-white/90">{trimmedName || 'Adınız'}</div>
            <div className="absolute bottom-4 left-4">
              <div className="rounded-full bg-black/50 px-3 py-1.5">
                <VuMeter meterRef={meterRef} active={micOn && !!micTrack} />
              </div>
            </div>
            <div className="absolute inset-x-0 bottom-4 flex justify-center gap-4">
              <RoundToggle on={micOn && !!micTrack} onClick={toggleMic} iconOn={Mic} iconOff={MicOff} label={micOn ? 'Mikrofonu kapat' : 'Mikrofonu aç'} />
              <RoundToggle on={camOn && !!camTrack} onClick={toggleCam} iconOn={Video} iconOff={VideoOff} label={camOn ? 'Kamerayı kapat' : 'Kamerayı aç'} />
            </div>
            <button
              type="button"
              onClick={() => setShowSettings((v) => !v)}
              className="absolute bottom-4 right-4 flex h-11 w-11 items-center justify-center rounded-full bg-black/40 text-white hover:bg-black/60"
              title="Cihaz ayarları"
            >
              <Settings2 size={20} />
            </button>
          </div>

          {showSettings && (
            <div className="pop-in mt-3 grid gap-3 rounded-xl bg-meet-surface p-4 sm:grid-cols-3">
              <DeviceSelect label="Mikrofon" value={sel.audio} options={devices.audioInputs} onChange={(v) => changeDevice('audio', v)} />
              <DeviceSelect label="Kamera" value={sel.video} options={devices.videoInputs} onChange={(v) => changeDevice('video', v)} />
              <DeviceSelect label="Hoparlör" value={sel.output} options={devices.audioOutputs} onChange={(v) => changeDevice('output', v)} />
            </div>
          )}

          {(insecure || uniqueErrors.length > 0 || notice) && (
            <div className="mt-3 space-y-2">
              {notice && <div className="rounded-lg bg-meet-surface px-4 py-3 text-sm text-white/80">{notice}</div>}
              {insecure ? (
                <Alert>Bu sayfa güvenli bağlamda (HTTPS) açılmadı. Kamera ve mikrofon yalnızca HTTPS veya localhost üzerinde çalışır; yine de katılıp başkalarını izleyebilirsiniz.</Alert>
              ) : (
                uniqueErrors.map((m) => <Alert key={m}>{m}</Alert>)
              )}
            </div>
          )}
        </section>

        {/* Katılım */}
        <section className="flex w-full max-w-md flex-1 flex-col items-center text-center">
          <h1 className="text-3xl font-normal text-white">{roomFromUrl ? 'Katılmaya hazır mısınız?' : 'Görüntülü toplantı, herkes için'}</h1>
          <p className="mt-2 text-white/60">
            {roomFromUrl ? (
              <>
                Toplantı kodu: <span className="font-mono text-meet-blue">{roomFromUrl}</span>
              </>
            ) : (
              'Sunucusuz, tarayıcıdan tarayıcıya güvenli görüntülü görüşme.'
            )}
          </p>

          <label className="mt-6 w-full text-left">
            <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-white/50">Adınız</span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value.slice(0, 40))}
              placeholder="Adınızı girin"
              autoFocus
              className="w-full rounded-lg border border-meet-border bg-transparent px-4 py-3 text-white outline-none placeholder:text-white/30 focus:border-meet-blue"
              onKeyDown={(e) => e.key === 'Enter' && roomFromUrl && join(roomFromUrl)}
            />
          </label>

          {roomFromUrl ? (
            <div className="mt-5 flex w-full flex-col gap-3">
              <button
                type="button"
                disabled={!trimmedName || loading}
                onClick={() => join(roomFromUrl)}
                className="rounded-full bg-meet-accent px-6 py-3 font-medium text-white shadow transition hover:bg-[#1765cc] disabled:cursor-not-allowed disabled:opacity-40"
              >
                Şimdi katıl
              </button>
              <button
                type="button"
                disabled={!trimmedName || loading}
                onClick={() => join(generateRoomId())}
                className="rounded-full border border-meet-border px-6 py-3 font-medium text-meet-blue transition hover:bg-white/5 disabled:opacity-40"
              >
                Bunun yerine yeni toplantı başlat
              </button>
            </div>
          ) : (
            <div className="mt-5 flex w-full flex-col gap-4">
              <button
                type="button"
                disabled={!trimmedName || loading}
                onClick={() => join(generateRoomId())}
                className="flex items-center justify-center gap-2 rounded-full bg-meet-accent px-6 py-3 font-medium text-white shadow transition hover:bg-[#1765cc] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <VideoIcon size={18} /> Yeni toplantı oluştur
              </button>
              <div className="flex items-center gap-3 text-xs text-white/40">
                <span className="h-px flex-1 bg-white/10" /> veya <span className="h-px flex-1 bg-white/10" />
              </div>
              <form onSubmit={joinWithCode} className="flex gap-2">
                <div className="relative flex-1">
                  <Keyboard size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-white/40" />
                  <input
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="Kod veya bağlantı girin"
                    className="w-full rounded-lg border border-meet-border bg-transparent py-3 pl-10 pr-3 text-white outline-none placeholder:text-white/30 focus:border-meet-blue"
                  />
                </div>
                <button
                  type="submit"
                  disabled={!trimmedName || !sanitizeRoomId(parseRoomInput(code)) || loading}
                  className="rounded-lg px-4 font-medium text-meet-blue transition hover:bg-white/5 disabled:text-white/30"
                >
                  Katıl
                </button>
              </form>
            </div>
          )}
          {!trimmedName && <p className="mt-3 text-sm text-white/40">Devam etmek için adınızı yazın.</p>}
        </section>
      </main>
    </div>
  );
}

function DeviceSelect({ label, value, options, onChange }) {
  return (
    <label className="text-left text-sm">
      <span className="mb-1 block text-white/50">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={!options.length}
        className="w-full truncate rounded-lg border border-meet-border bg-meet-bg px-3 py-2 text-white outline-none focus:border-meet-blue disabled:opacity-50"
      >
        {!options.length && <option value="">Varsayılan</option>}
        {options.map((d, i) => (
          <option key={d.deviceId} value={d.deviceId}>
            {d.label || `${label} ${i + 1}`}
          </option>
        ))}
      </select>
    </label>
  );
}

function Alert({ children }) {
  return (
    <div className="flex items-start gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-left text-sm text-amber-100">
      <AlertTriangle size={18} className="mt-0.5 shrink-0 text-amber-400" />
      <span>{children}</span>
    </div>
  );
}
