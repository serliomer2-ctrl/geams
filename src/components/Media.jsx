import { useEffect, useRef } from 'react';
import { colorFor, cx, initials } from '../lib/utils';

/** srcObject'i yöneten <video>. Ses ayrı <audio> öğelerinden çalınır, bu yüzden hep sessiz. */
export function StreamVideo({ stream, mirror = false, fit = 'cover', className }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (el.srcObject !== stream) el.srcObject = stream || null;
    if (stream) el.play().catch(() => {});
  }, [stream]);
  return (
    <video
      ref={ref}
      autoPlay
      playsInline
      muted
      className={cx('h-full w-full bg-black', fit === 'contain' ? 'object-contain' : 'object-cover', mirror && '-scale-x-100', className)}
    />
  );
}

/** Uzak katılımcının sesini çalar. Otomatik oynatma engellenirse onBlocked çağrılır. */
export function RemoteAudio({ stream, sinkId, onBlocked }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !stream) return;
    el.srcObject = stream;
    el.play().catch(() => onBlocked?.());
  }, [stream, onBlocked]);
  useEffect(() => {
    const el = ref.current;
    if (el && sinkId && typeof el.setSinkId === 'function') el.setSinkId(sinkId).catch(() => {});
  }, [sinkId]);
  return <audio ref={ref} autoPlay className="hidden" />;
}

export function Avatar({ name, seed, size = 96, speaking = false }) {
  const bg = colorFor(seed || name);
  return (
    <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
      {speaking && <span className="absolute inset-0 animate-ping rounded-full opacity-30" style={{ background: bg }} />}
      <div
        className={cx('relative flex items-center justify-center rounded-full font-medium text-white transition-shadow', speaking && 'ring-4 ring-meet-blue/60')}
        style={{ width: size, height: size, background: bg, fontSize: size * 0.4 }}
      >
        {initials(name)}
      </div>
    </div>
  );
}
