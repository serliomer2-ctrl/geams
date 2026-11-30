import { Hand, Loader2, MicOff, MonitorUp, Pin, PinOff } from 'lucide-react';
import { useAudioLevel } from '../lib/audioLevel';
import { cx } from '../lib/utils';
import { Avatar, StreamVideo } from './Media';

/**
 * Tek bir katılımcı karesi.
 *  videoStream: gösterilecek görüntü (yerel ise sadece video track)
 *  audioStream: konuşma algılaması için analiz edilecek ses
 */
export default function VideoTile({
  id,
  name,
  isLocal = false,
  videoStream,
  audioStream,
  state,
  connected = true,
  pinned = false,
  onPin,
  compact = false,
  presenting = false,
  net,
}) {
  const speaking = useAudioLevel(audioStream, { enabled: state.mic });
  const showVideo = !!videoStream && (state.cam || state.screen);
  const isScreen = state.screen;
  const avatarSize = compact ? 56 : 96;

  return (
    <div
      className={cx(
        'group relative h-full w-full overflow-hidden rounded-xl bg-meet-tile transition-shadow duration-150',
        speaking && 'speaking-ring',
      )}
    >
      {/* Video her zaman DOM'da kalır; kapalıyken gizlenir. */}
      {videoStream && (
        <div className={cx('absolute inset-0 transition-opacity', showVideo ? 'opacity-100' : 'opacity-0')}>
          <StreamVideo stream={videoStream} mirror={isLocal && !isScreen} fit={isScreen ? 'contain' : 'cover'} />
        </div>
      )}

      {!showVideo && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#2a2d31]">
          <Avatar name={name} seed={id} size={avatarSize} speaking={speaking} />
        </div>
      )}

      {connected && net?.level === 0 && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/60 text-sm text-white/85">
          <Loader2 className="animate-spin" size={24} />
          Bağlantı koptu, yeniden deneniyor…
        </div>
      )}

      {!connected && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/50 text-sm text-white/80">
          <Loader2 className="animate-spin" size={28} />
          Bağlanıyor…
        </div>
      )}

      {isLocal && isScreen && presenting && (
        <div className="absolute left-1/2 top-3 flex -translate-x-1/2 items-center gap-2 rounded-full bg-meet-accent/90 px-3 py-1 text-xs font-medium text-white shadow">
          <MonitorUp size={14} /> Ekranınızı paylaşıyorsunuz
        </div>
      )}

      {/* Sağ üst: mikrofon kapalı / konuşma göstergesi */}
      <div className="absolute right-2 top-2 flex items-center gap-1.5">
        {state.rec && (
          <span className="flex items-center gap-1 rounded-full bg-meet-red px-2 py-0.5 text-[10px] font-bold tracking-wide text-white" title="Bu katılımcı toplantıyı kaydediyor">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" /> REC
          </span>
        )}
        {net && <SignalBars net={net} />}
        {!state.mic ? (
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-black/50 text-white" title="Mikrofon kapalı">
            <MicOff size={15} />
          </span>
        ) : (
          <span className={cx('flex h-7 w-7 items-center justify-center rounded-full', speaking ? 'bg-meet-accent' : 'bg-black/30')}>
            <SpeakingBars active={speaking} />
          </span>
        )}
      </div>

      {state.hand && (
        <div className="absolute left-2 top-2 flex items-center gap-1 rounded-full bg-amber-400 px-2.5 py-1 text-xs font-semibold text-black shadow">
          <Hand size={14} className="hand-wave" /> {!compact && 'El kaldırdı'}
        </div>
      )}

      {/* Alt: isim etiketi */}
      <div className="absolute bottom-2 left-2 flex max-w-[85%] items-center gap-1.5 rounded-md bg-black/45 px-2 py-1 text-sm text-white">
        {isScreen && <MonitorUp size={14} className="shrink-0 text-meet-blue" />}
        <span className="truncate">
          {isScreen ? `${isLocal ? 'Siz' : name} (sunum)` : isLocal ? `${name} (Siz)` : name}
        </span>
      </div>

      {onPin && (
        <button
          type="button"
          onClick={() => onPin(pinned ? null : id)}
          className="absolute bottom-2 right-2 flex h-8 w-8 items-center justify-center rounded-full bg-black/50 text-white opacity-0 transition hover:bg-black/70 group-hover:opacity-100 focus:opacity-100"
          title={pinned ? 'Sabitlemeyi kaldır' : 'Sabitle'}
        >
          {pinned ? <PinOff size={15} /> : <Pin size={15} />}
        </button>
      )}
    </div>
  );
}

function SpeakingBars({ active }) {
  return (
    <span className="flex h-3 items-end gap-[2px]">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className={cx('w-[3px] rounded-full bg-white transition-all duration-150', active ? 'animate-pulse' : '')}
          style={{ height: active ? `${[60, 100, 70][i]}%` : '25%', animationDelay: `${i * 120}ms` }}
        />
      ))}
    </span>
  );
}

const LEVEL_COLOR = ['#ea4335', '#ea4335', '#fbbc04', '#34a853'];
const LEVEL_TEXT = ['Bağlantı koptu', 'Zayıf bağlantı', 'Orta bağlantı', 'İyi bağlantı'];

/** WebRTC getStats() tabanlı sinyal gücü göstergesi (üzerine gelince gecikme). */
function SignalBars({ net }) {
  const color = LEVEL_COLOR[net.level];
  return (
    <span className="group/net relative flex h-7 w-7 cursor-default items-center justify-center rounded-full bg-black/40" tabIndex={0} aria-label={`${LEVEL_TEXT[net.level]}${net.rtt != null ? `, gecikme ${net.rtt} ms` : ''}`}>
      <span className="flex h-3 items-end gap-[2px]">
        {[1, 2, 3].map((i) => (
          <span key={i} className="w-[3px] rounded-sm" style={{ height: `${i * 33}%`, background: net.level >= i ? color : 'rgba(255,255,255,0.3)' }} />
        ))}
      </span>
      <span className="pointer-events-none absolute right-0 top-full z-20 mt-1.5 hidden whitespace-nowrap rounded-lg bg-black/85 px-2.5 py-1.5 text-left text-[11px] leading-relaxed text-white shadow-lg group-hover/net:block group-focus/net:block">
        <b style={{ color }}>{LEVEL_TEXT[net.level]}</b>
        <br />
        Gecikme: {net.rtt != null ? `${net.rtt} ms` : 'ölçülüyor…'}
        <br />
        Paket kaybı: {net.loss != null ? `%${net.loss}` : '—'}
      </span>
    </span>
  );
}
