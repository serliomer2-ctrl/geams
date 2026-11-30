// Toplantı kaydı: MediaRecorder API.
// Görüntü: getDisplayMedia ile toplantı sekmesi (Chrome'da preferCurrentTab ile
// doğrudan bu sekme önerilir). Ses: kendi mikrofonunuz + tüm uzak katılımcılar,
// Web Audio ile tek kanala karıştırılır.

import { getAudioContext } from './media';

export function canRecord() {
  return typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getDisplayMedia;
}

function pickMime() {
  const types = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'];
  return types.find((t) => MediaRecorder.isTypeSupported?.(t)) || '';
}

export class MeetingRecorder {
  constructor({ onStop } = {}) {
    this.onStop = onStop;
    this.sources = new Map(); // track.id → MediaStreamAudioSourceNode
    this.chunks = [];
  }

  async start() {
    const display = await navigator.mediaDevices.getDisplayMedia({
      video: { frameRate: { ideal: 30 }, displaySurface: 'browser' },
      audio: false,
      preferCurrentTab: true,
      selfBrowserSurface: 'include',
      surfaceSwitching: 'exclude',
    });
    this.display = display;
    const ctx = getAudioContext();
    this.dest = ctx.createMediaStreamDestination();
    // Sessizlikte de ses izi olsun (bazı tarayıcılar boş ses izinde kaydı durdurur).
    const keepAlive = ctx.createConstantSource?.();
    if (keepAlive) {
      const g = ctx.createGain();
      g.gain.value = 0;
      keepAlive.connect(g).connect(this.dest);
      keepAlive.start();
      this.keepAlive = keepAlive;
    }

    const stream = new MediaStream([...display.getVideoTracks(), ...this.dest.stream.getAudioTracks()]);
    this.mime = pickMime();
    this.rec = new MediaRecorder(stream, { ...(this.mime ? { mimeType: this.mime } : {}), videoBitsPerSecond: 3_000_000 });
    this.chunks = [];
    this.rec.ondataavailable = (e) => e.data?.size && this.chunks.push(e.data);
    this.rec.onstop = () => this._finish();
    display.getVideoTracks()[0].addEventListener('ended', () => this.stop());
    this.rec.start(1000);
    this.startedAt = Date.now();
  }

  /** Kaydedilecek ses akışlarını güncelle (katılımcı girip çıktıkça). */
  setAudioStreams(streams) {
    if (!this.dest) return;
    const ctx = getAudioContext();
    const wanted = new Map();
    for (const s of streams) {
      const t = s?.getAudioTracks?.()[0];
      if (t && t.readyState === 'live') wanted.set(t.id, t);
    }
    for (const [id, node] of this.sources) {
      if (!wanted.has(id)) {
        node.disconnect();
        this.sources.delete(id);
      }
    }
    for (const [id, t] of wanted) {
      if (this.sources.has(id)) continue;
      const node = ctx.createMediaStreamSource(new MediaStream([t]));
      node.connect(this.dest);
      this.sources.set(id, node);
    }
  }

  stop() {
    if (this.rec && this.rec.state !== 'inactive') this.rec.stop();
    else this._finish();
  }

  _finish() {
    if (this.finished) return;
    this.finished = true;
    this.display?.getTracks().forEach((t) => t.stop());
    this.sources.forEach((n) => n.disconnect());
    this.sources.clear();
    try {
      this.keepAlive?.stop();
    } catch {
      /* yoksay */
    }
    const type = this.rec?.mimeType || this.mime || 'video/webm';
    const blob = new Blob(this.chunks, { type });
    const ext = type.includes('mp4') ? 'mp4' : 'webm';
    if (blob.size > 0) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `toplanti-kaydi.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    }
    this.onStop?.({ size: blob.size, durationSec: Math.round((Date.now() - (this.startedAt || Date.now())) / 1000) });
  }
}
