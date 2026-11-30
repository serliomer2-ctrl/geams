import { useMemo, useRef, useState } from 'react';
import { Ban, Coffee, Building2, Droplets, Mic, MicOff, Music2, Sparkles, Video, VideoOff, Loader2 } from 'lucide-react';
import { localMedia, useLocalMedia } from '../lib/localMedia';
import { useAudioLevel } from '../lib/audioLevel';
import { describeMediaError, getAudioContext, isSecureMediaContext, playTestMelody, setOutputDevice } from '../lib/media';
import { settingsStore, useStore } from '../lib/store';
import { getBackgroundThumb } from '../lib/backgrounds';
import { cx } from '../lib/utils';
import { Avatar, StreamVideo } from './Media';
import { Alert } from './ui';

export const BACKGROUNDS = [
  { id: 'none', label: 'Yok', icon: Ban },
  { id: 'blur', label: 'Bulanıklaştır', icon: Droplets },
  { id: 'office', label: 'Modern Ofis', icon: Building2 },
  { id: 'cafe', label: 'Kafe', icon: Coffee },
];

/** Gerçek zamanlı zıplayan ses dalgası çubukları. --level CSS değişkeniyle sürülür (render yok). */
export function WaveMeter({ meterRef, active, bars = 18, className }) {
  const shape = useMemo(() => Array.from({ length: bars }, (_, i) => 0.35 + 0.65 * Math.sin((i / (bars - 1)) * Math.PI) * (0.7 + ((i * 37) % 10) / 33)), [bars]);
  return (
    <div ref={meterRef} className={cx('flex h-8 items-center gap-[3px]', className)} style={{ '--level': 0 }} aria-label="Mikrofon ses seviyesi">
      {shape.map((k, i) => (
        <span
          key={i}
          className={cx('w-[4px] rounded-full transition-[height] duration-75', active ? 'bg-meet-blue' : 'bg-white/25')}
          style={{ height: `calc(10% + min(90%, var(--level) * ${Math.round(k * 160)}%))` }}
        />
      ))}
    </div>
  );
}

export function BackgroundPicker({ value, onChange, engine }) {
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-medium uppercase tracking-wide text-white/50">Arka plan</span>
        {value !== 'none' && (
          <span className={cx('flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px]', engine === 'ai' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-white/10 text-white/60')}>
            {engine === 'loading' ? <Loader2 size={11} className="animate-spin" /> : <Sparkles size={11} />}
            {engine === 'ai' ? 'Yapay zekâ ile kişi ayırma' : engine === 'loading' ? 'Model yükleniyor…' : engine === 'basic' ? 'Basit mod' : 'Kamera kapalı'}
          </span>
        )}
      </div>
      <div className="grid grid-cols-4 gap-2">
        {BACKGROUNDS.map((b) => {
          const thumb = b.id === 'office' || b.id === 'cafe' ? getBackgroundThumb(b.id) : null;
          return (
            <button
              key={b.id}
              type="button"
              onClick={() => onChange(b.id)}
              title={b.label}
              className={cx(
                'group relative aspect-video overflow-hidden rounded-lg border-2 transition',
                value === b.id ? 'border-meet-accent ring-2 ring-meet-accent/30' : 'border-transparent hover:border-white/30',
              )}
            >
              {thumb ? (
                <img src={thumb} alt="" className="h-full w-full object-cover" />
              ) : (
                <div className={cx('flex h-full w-full items-center justify-center', b.id === 'blur' ? 'bg-gradient-to-br from-slate-500/60 to-slate-800/60' : 'bg-white/5')}>
                  <b.icon size={18} className="text-white/80" />
                </div>
              )}
              <span className="absolute inset-x-0 bottom-0 truncate bg-black/55 px-1 py-0.5 text-[10px] text-white">{b.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function DeviceSelect({ label, value, options, onChange }) {
  return (
    <label className="block min-w-0 text-left text-xs">
      <span className="mb-1 block text-white/50">{label}</span>
      <select
        value={options.some((o) => o.deviceId === value) ? value : ''}
        onChange={(e) => onChange(e.target.value)}
        disabled={!options.length}
        className="w-full truncate rounded-lg border border-meet-border bg-meet-bg px-2.5 py-2 text-sm text-white outline-none focus:border-meet-blue disabled:opacity-50"
      >
        <option value="">{options.length ? 'Sistem varsayılanı' : 'Cihaz bulunamadı'}</option>
        {options.map((d, i) => (
          <option key={d.deviceId} value={d.deviceId}>
            {d.label || `${label} ${i + 1}`}
          </option>
        ))}
      </select>
    </label>
  );
}

function RoundToggle({ on, onClick, iconOn: IconOn, iconOff: IconOff, label }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      className={cx(
        'flex h-12 w-12 items-center justify-center rounded-full border transition',
        on ? 'border-white/60 bg-black/20 text-white backdrop-blur hover:bg-white/10' : 'border-meet-red bg-meet-red text-white hover:brightness-110',
      )}
    >
      {on ? <IconOn size={20} /> : <IconOff size={20} />}
    </button>
  );
}

/** Ana menünün merkezindeki hazırlık stüdyosu. */
export default function GreenRoom({ name }) {
  const lm = useLocalMedia();
  const settings = useStore(settingsStore);
  const meterRef = useRef(null);
  const [playing, setPlaying] = useState(false);

  const previewStream = useMemo(() => (lm.videoTrack ? new MediaStream([lm.videoTrack]) : null), [lm.videoTrack]);
  const micStream = useMemo(() => (lm.micTrack ? new MediaStream([lm.micTrack]) : null), [lm.micTrack]);
  const speaking = useAudioLevel(micStream, { meterRef, enabled: lm.micOn });

  const errors = [lm.videoError && describeMediaError(lm.videoError, 'Kamera'), lm.audioError && describeMediaError(lm.audioError, 'Mikrofon')].filter(Boolean);
  const insecure = !isSecureMediaContext();

  const testSpeaker = () => {
    getAudioContext();
    setOutputDevice(settings.devices.output);
    const ms = playTestMelody();
    setPlaying(true);
    setTimeout(() => setPlaying(false), ms);
  };

  const res = lm.camTrack?.getSettings?.();

  return (
    <div className="space-y-4">
      <div className={cx('relative aspect-video w-full overflow-hidden rounded-2xl bg-[#202124] shadow-2xl transition-shadow', speaking && 'speaking-ring')}>
        {previewStream ? (
          <StreamVideo stream={previewStream} mirror />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-3 pb-12">
            {!lm.ready ? (
              <span className="flex items-center gap-2 text-white/70">
                <Loader2 size={18} className="animate-spin" /> Kamera başlatılıyor…
              </span>
            ) : (
              <>
                <Avatar name={name || 'Sen'} size={92} speaking={speaking} />
                <span className="hidden text-sm text-white/60 sm:block">{lm.videoError ? 'Kamera kullanılamıyor — sesli katılabilirsiniz' : 'Kamera kapalı'}</span>
              </>
            )}
          </div>
        )}

        <div className="absolute left-3 top-3 flex items-center gap-2">
          <span className="rounded-md bg-black/45 px-2 py-1 text-xs text-white/90">{name || 'Adınız'}</span>
          {res?.width && <span className="rounded-md bg-black/45 px-2 py-1 font-mono text-[11px] text-white/70">{res.height}p</span>}
        </div>
        <div className="absolute bottom-3 left-3 rounded-full bg-black/50 px-3 py-1 backdrop-blur">
          <WaveMeter meterRef={meterRef} active={lm.micOn && !!lm.micTrack} bars={14} className="h-6" />
        </div>
        <div className="absolute inset-x-0 bottom-3 flex justify-center gap-3">
          <RoundToggle on={lm.micOn} onClick={() => localMedia.setMicOn(!lm.micOn)} iconOn={Mic} iconOff={MicOff} label={lm.micOn ? 'Mikrofonu kapat' : 'Mikrofonu aç'} />
          <RoundToggle on={lm.camOn} onClick={() => localMedia.setCamOn(!lm.camOn)} iconOn={Video} iconOff={VideoOff} label={lm.camOn ? 'Kamerayı kapat' : 'Kamerayı aç'} />
        </div>
      </div>

      {(insecure || errors.length > 0) && (
        <div className="space-y-2">
          {insecure ? (
            <Alert>Bu sayfa HTTPS üzerinden açılmadı. Kamera ve mikrofon yalnızca HTTPS veya localhost üzerinde çalışır; yine de toplantılara izleyici olarak katılabilirsiniz.</Alert>
          ) : (
            [...new Set(errors)].map((m) => <Alert key={m}>{m}</Alert>)
          )}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <BackgroundPicker value={lm.background} onChange={(v) => localMedia.setBackground(v)} engine={lm.engine} />
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <DeviceSelect label="Kamera" value={settings.devices.video} options={lm.devices.videoInputs} onChange={(v) => localMedia.setDevice('video', v)} />
            <DeviceSelect label="Mikrofon" value={settings.devices.audio} options={lm.devices.audioInputs} onChange={(v) => localMedia.setDevice('audio', v)} />
          </div>
          <div className="grid grid-cols-[1fr_auto] items-end gap-2">
            <DeviceSelect label="Hoparlör" value={settings.devices.output} options={lm.devices.audioOutputs} onChange={(v) => localMedia.setDevice('output', v)} />
            <button
              type="button"
              onClick={testSpeaker}
              disabled={playing}
              className="flex h-[38px] items-center gap-1.5 rounded-lg border border-meet-border px-3 text-sm text-meet-blue transition hover:bg-white/5 disabled:opacity-70"
            >
              <Music2 size={15} className={playing ? 'animate-bounce' : ''} />
              {playing ? 'Çalıyor…' : 'Test Sesi Çal'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
