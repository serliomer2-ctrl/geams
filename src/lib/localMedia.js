// Uygulama genelinde TEK yerel medya yöneticisi.
// Ana menüdeki Green Room ile toplantı odası aynı kamerayı/mikrofonu ve aynı
// arka plan işlem hattını kullanır; ekranlar arası geçişte akış kesilmez.

import { useSyncExternalStore } from 'react';
import { acquireMedia, listDevices, qualityConstraints, stopTrack } from './media';
import { BackgroundProcessor } from './effects';
import { settingsStore, updateSettings } from './store';

class LocalMedia {
  constructor() {
    const s = settingsStore.get();
    this.state = {
      ready: false,
      micTrack: null,
      camTrack: null, // ham kamera
      videoTrack: null, // gönderilen/önizlenen (işlenmiş veya ham)
      micOn: s.micOn,
      camOn: s.camOn,
      audioError: null,
      videoError: null,
      devices: { audioInputs: [], videoInputs: [], audioOutputs: [] },
      background: s.background,
      engine: 'none', // 'none' | 'loading' | 'ai' | 'basic'
    };
    this.listeners = new Set();
    this.videoActive = true;
    this.processor = null;
    this._busy = Promise.resolve();
  }

  subscribe = (fn) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  getSnapshot = () => this.state;

  _set(patch) {
    this.state = { ...this.state, ...patch };
    this.state.videoTrack = this._computeVideoTrack();
    this.listeners.forEach((l) => l());
  }

  _computeVideoTrack() {
    const { camTrack, background } = this.state;
    if (!camTrack) return null;
    if (background !== 'none' && this.processor) return this.processor.track;
    return camTrack;
  }

  // İşlemleri sırayla çalıştır (hızlı tıklamalarda yarış durumu olmasın).
  _queue(fn) {
    this._busy = this._busy.then(fn, fn);
    return this._busy;
  }

  init() {
    if (this._inited) return this._busy;
    this._inited = true;
    navigator.mediaDevices?.addEventListener?.('devicechange', () => this.refreshDevices());
    return this._queue(async () => {
      const s = settingsStore.get();
      const r = await acquireMedia({
        audioDeviceId: s.devices.audio || undefined,
        videoDeviceId: s.devices.video || undefined,
        wantVideo: this.state.camOn && this.videoActive,
      });
      if (r.audioTrack) r.audioTrack.enabled = this.state.micOn;
      this._set({
        ready: true,
        micTrack: r.audioTrack,
        camTrack: r.videoTrack,
        audioError: r.audioTrack ? null : r.audioError,
        videoError: r.videoTrack || !this.state.camOn || !this.videoActive ? null : r.videoError,
        micOn: !!r.audioTrack && this.state.micOn,
        camOn: this.videoActive ? !!r.videoTrack : this.state.camOn,
      });
      this._syncProcessor();
      await this.refreshDevices();
    });
  }

  async refreshDevices() {
    try {
      this._set({ devices: await listDevices() });
    } catch {
      /* yoksay */
    }
  }

  setMicOn(on) {
    return this._queue(async () => {
      if (this.state.micTrack) {
        this.state.micTrack.enabled = on;
        this._set({ micOn: on });
        updateSettings({ micOn: on });
        return true;
      }
      if (!on) return true;
      const r = await acquireMedia({ wantVideo: false, audioDeviceId: settingsStore.get().devices.audio || undefined });
      if (!r.audioTrack) {
        this._set({ audioError: r.audioError });
        return false;
      }
      this._set({ micTrack: r.audioTrack, micOn: true, audioError: null });
      updateSettings({ micOn: true });
      this.refreshDevices();
      return true;
    });
  }

  setCamOn(on, { remember = true } = {}) {
    return this._queue(async () => {
      if (remember) updateSettings({ camOn: on });
      if (!on) {
        stopTrack(this.state.camTrack);
        this._set({ camOn: false, camTrack: null });
        this._syncProcessor();
        return true;
      }
      this._set({ camOn: true });
      return this._startCamera();
    });
  }

  /** Kamera tercihini koruyarak donanımı geçici kapat/aç (ör. ana menüde başka sekmedeyken). */
  setVideoActive(active) {
    return this._queue(async () => {
      this.videoActive = active;
      if (!this.state.ready) return; // init() bu bayrağı dikkate alır
      if (!active) {
        stopTrack(this.state.camTrack);
        this._set({ camTrack: null });
        this._syncProcessor();
      } else if (this.state.camOn && !this.state.camTrack) {
        await this._startCamera();
      }
    });
  }

  async _startCamera() {
    if (!this.videoActive) return true;
    const r = await acquireMedia({ wantAudio: false, videoDeviceId: settingsStore.get().devices.video || undefined });
    if (!r.videoTrack) {
      this._set({ camOn: false, videoError: r.videoError });
      return false;
    }
    stopTrack(this.state.camTrack);
    this._set({ camTrack: r.videoTrack, videoError: null });
    this._syncProcessor();
    this.refreshDevices();
    return true;
  }

  setDevice(kind, deviceId) {
    updateSettings({ devices: { ...settingsStore.get().devices, [kind]: deviceId } });
    if (kind === 'output') return Promise.resolve();
    return this._queue(async () => {
      if (kind === 'audio') {
        const r = await acquireMedia({ wantVideo: false, audioDeviceId: deviceId || undefined });
        if (r.audioTrack) {
          r.audioTrack.enabled = this.state.micOn;
          const old = this.state.micTrack;
          this._set({ micTrack: r.audioTrack, audioError: null });
          stopTrack(old);
        }
      } else if (kind === 'video' && this.state.camOn && this.videoActive) {
        const old = this.state.camTrack;
        stopTrack(old); // bazı cihazlar iki kamerayı aynı anda açamaz
        const r = await acquireMedia({ wantAudio: false, videoDeviceId: deviceId || undefined });
        this._set({ camTrack: r.videoTrack, camOn: !!r.videoTrack, videoError: r.videoTrack ? null : r.videoError });
        this._syncProcessor();
      }
    });
  }

  /** 720p ↔ 360p: getUserMedia kısıtlamalarını gerçekten değiştirir. */
  setQuality(q) {
    updateSettings({ quality: q });
    return this._queue(async () => {
      const t = this.state.camTrack;
      if (!t) return;
      try {
        await t.applyConstraints({ ...qualityConstraints(q), frameRate: { ideal: 30, max: 30 } });
        this._set({}); // çözünürlük bilgisini yenile
      } catch {
        await this._startCamera();
      }
    });
  }

  setBackground(mode) {
    updateSettings({ background: mode });
    this._set({ background: mode });
    this._syncProcessor();
  }

  _syncProcessor() {
    const { camTrack, background } = this.state;
    if (background === 'none' || !camTrack) {
      // Kamera kapalıyken işlemciyi bekletmeye gerek yok.
      if (this.processor && (!camTrack || background === 'none')) {
        this.processor.stop();
        this.processor = null;
      }
      this._set({ engine: 'none' });
      return;
    }
    if (!this.processor) {
      this.processor = new BackgroundProcessor({ onEngine: (e) => this._set({ engine: e }) });
    }
    this.processor.setSource(camTrack);
    this.processor.setMode(background);
    this._set({ engine: this.processor.engine });
  }

  /** Çıkış yapıldığında kamerayı/mikrofonu tamamen bırak. */
  shutdown() {
    return this._queue(async () => {
      stopTrack(this.state.micTrack);
      stopTrack(this.state.camTrack);
      this.processor?.stop();
      this.processor = null;
      this._inited = false;
      const s = settingsStore.get();
      this._set({ ready: false, micTrack: null, camTrack: null, micOn: s.micOn, camOn: s.camOn, audioError: null, videoError: null, engine: 'none' });
    });
  }

  /** Mevcut ham kamera çözünürlüğü (ayarlarda göstermek için). */
  resolution() {
    const s = this.state.camTrack?.getSettings?.();
    return s?.width ? `${s.width}×${s.height}` : null;
  }
}

export const localMedia = new LocalMedia();

export function useLocalMedia() {
  return useSyncExternalStore(localMedia.subscribe, localMedia.getSnapshot, localMedia.getSnapshot);
}
