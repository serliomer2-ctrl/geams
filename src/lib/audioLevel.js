// Gerçek ses seviyesi ölçümü: AudioContext + AnalyserNode.
// Tek bir requestAnimationFrame döngüsü tüm akışları ölçer; her abone
// 0..1 arası seviye ve "konuşuyor mu" bilgisini alır.

import { useEffect, useRef, useState } from 'react';
import { getAudioContext } from './media';

const entries = new Map(); // key → { analyser, source, data, listeners:Set, level, speaking, lastLoud }
let rafId = null;

const SPEAK_THRESHOLD = 0.06; // RMS eşiği
const HOLD_MS = 450; // konuşma bittikten sonra çerçeve ne kadar yanık kalsın

function loop() {
  const now = performance.now();
  for (const e of entries.values()) {
    e.analyser.getFloatTimeDomainData(e.data);
    let sum = 0;
    for (let i = 0; i < e.data.length; i++) sum += e.data[i] * e.data[i];
    const rms = Math.sqrt(sum / e.data.length);
    // Görsel seviyeyi yumuşat (hızlı yüksel, yavaş düş).
    const target = Math.min(1, rms * 4.5);
    e.level = target > e.level ? target : e.level * 0.85 + target * 0.15;
    if (rms > SPEAK_THRESHOLD) e.lastLoud = now;
    const speaking = now - e.lastLoud < HOLD_MS;
    const changed = speaking !== e.speaking;
    e.speaking = speaking;
    for (const fn of e.listeners) fn(e.level, speaking, changed);
  }
  rafId = entries.size ? requestAnimationFrame(loop) : null;
}

function keyFor(stream) {
  const t = stream.getAudioTracks()[0];
  return t ? t.id : null;
}

/** Bir MediaStream'in ses seviyesine abone ol. Abonelik iptal fonksiyonu döner. */
export function subscribeAudioLevel(stream, listener) {
  if (!stream) return () => {};
  const key = keyFor(stream);
  const ctx = getAudioContext();
  if (!key || !ctx) return () => {};

  let e = entries.get(key);
  if (!e) {
    const track = stream.getAudioTracks()[0];
    const source = ctx.createMediaStreamSource(new MediaStream([track]));
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = 0.3;
    source.connect(analyser);
    e = { source, analyser, data: new Float32Array(analyser.fftSize), listeners: new Set(), level: 0, speaking: false, lastLoud: 0 };
    entries.set(key, e);
  }
  e.listeners.add(listener);
  if (!rafId) rafId = requestAnimationFrame(loop);

  return () => {
    e.listeners.delete(listener);
    if (e.listeners.size === 0) {
      try {
        e.source.disconnect();
      } catch {
        /* yoksay */
      }
      entries.delete(key);
    }
  };
}

/**
 * React hook'u: { speaking } state'i döner (sadece değiştiğinde render olur),
 * opsiyonel olarak bir DOM ref'ine seviyeyi doğrudan yazar (VU metre).
 */
export function useAudioLevel(stream, { meterRef, enabled = true } = {}) {
  const [speaking, setSpeaking] = useState(false);
  const trackId = stream?.getAudioTracks()[0]?.id;
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;

  useEffect(() => {
    if (!stream || !trackId) {
      setSpeaking(false);
      return undefined;
    }
    const unsub = subscribeAudioLevel(stream, (level, isSpeaking, changed) => {
      const on = enabledRef.current;
      if (meterRef?.current) meterRef.current.style.setProperty('--level', on ? level.toFixed(3) : '0');
      if (changed || !on) setSpeaking(on && isSpeaking);
    });
    return () => {
      unsub();
      setSpeaking(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stream, trackId]);

  return speaking && enabled;
}
