// Kamera / mikrofon / ekran erişimi ve "yer tutucu" (placeholder) track'ler.
//
// Neden yer tutucu? WebRTC bağlantısında her zaman 1 ses + 1 video gönderici
// (RTCRtpSender) olsun istiyoruz. Böylece kamerası olmayan biri bile sonradan
// ekran paylaşabilir veya kamerayı açabilir: sadece replaceTrack() çağırırız,
// yeniden müzakere (renegotiation) gerekmez.

import { settingsStore } from './store';

let sharedCtx = null;

/** Uygulama genelinde tek bir AudioContext. */
export function getAudioContext() {
  if (!sharedCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    sharedCtx = new Ctx();
  }
  if (sharedCtx.state === 'suspended') sharedCtx.resume().catch(() => {});
  return sharedCtx;
}

export function isSecureMediaContext() {
  return !!(window.isSecureContext && navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
}

export function canShareScreen() {
  return !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia);
}

/** Hata nesnesini kullanıcıya gösterilecek Türkçe mesaja çevirir. */
export function describeMediaError(err, kind = 'kamera/mikrofon') {
  if (!err) return null;
  switch (err.name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return `${kind} izni reddedildi. Adres çubuğundaki kilit simgesinden izin verebilirsiniz.`;
    case 'NotFoundError':
    case 'OverconstrainedError':
      return `Bu cihazda ${kind} bulunamadı.`;
    case 'NotReadableError':
    case 'AbortError':
      return `${kind} başka bir uygulama tarafından kullanılıyor olabilir.`;
    case 'InsecureContext':
      return 'Kamera ve mikrofon yalnızca HTTPS veya localhost üzerinde çalışır.';
    default:
      return `${kind} açılamadı (${err.name || 'bilinmeyen hata'}).`;
  }
}

function audioConstraints(deviceId) {
  return {
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
    ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
  };
}

export const QUALITY = {
  720: { width: 1280, height: 720, label: '720p HD (1280x720)' },
  360: { width: 640, height: 360, label: '360p Veri Tasarrufu (640x360)' },
};

export function qualityConstraints(q = settingsStore.get().quality) {
  const v = QUALITY[q] || QUALITY[720];
  return { width: { ideal: v.width }, height: { ideal: v.height } };
}

function videoConstraints(deviceId) {
  return {
    ...qualityConstraints(),
    frameRate: { ideal: 30, max: 30 },
    ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: 'user' }),
  };
}

/**
 * Kamera + mikrofon almayı dener, olmazsa kademeli olarak geri çekilir:
 *   ses+görüntü → sadece ses → sadece görüntü → hiçbiri
 * Asla exception fırlatmaz; uygulama her durumda çalışmaya devam eder.
 */
export async function acquireMedia(opts = {}) {
  const r = await acquireMediaOnce(opts);
  // Kayıtlı cihaz artık takılı değilse varsayılan cihazla tekrar dene.
  const stale = (e) => e && (e.name === 'OverconstrainedError' || e.name === 'NotFoundError');
  if ((opts.audioDeviceId && !r.audioTrack && stale(r.audioError)) || (opts.videoDeviceId && !r.videoTrack && stale(r.videoError))) {
    const retry = await acquireMediaOnce({
      ...opts,
      wantAudio: opts.wantAudio !== false && !r.audioTrack,
      wantVideo: opts.wantVideo !== false && !r.videoTrack,
      audioDeviceId: undefined,
      videoDeviceId: undefined,
    });
    return {
      audioTrack: r.audioTrack || retry.audioTrack,
      videoTrack: r.videoTrack || retry.videoTrack,
      audioError: r.audioTrack || retry.audioTrack ? null : retry.audioError || r.audioError,
      videoError: r.videoTrack || retry.videoTrack ? null : retry.videoError || r.videoError,
    };
  }
  return r;
}

async function acquireMediaOnce({ audioDeviceId, videoDeviceId, wantAudio = true, wantVideo = true } = {}) {
  const result = { audioTrack: null, videoTrack: null, audioError: null, videoError: null };

  if (!isSecureMediaContext()) {
    const e = { name: 'InsecureContext' };
    result.audioError = e;
    result.videoError = e;
    return result;
  }

  const md = navigator.mediaDevices;

  if (wantAudio && wantVideo) {
    try {
      const s = await md.getUserMedia({ audio: audioConstraints(audioDeviceId), video: videoConstraints(videoDeviceId) });
      result.audioTrack = s.getAudioTracks()[0] || null;
      result.videoTrack = s.getVideoTracks()[0] || null;
      return result;
    } catch {
      // Birlikte alınamadı → ayrı ayrı dene (ör. kamera yok ama mikrofon var).
    }
  }

  if (wantAudio) {
    try {
      const s = await md.getUserMedia({ audio: audioConstraints(audioDeviceId) });
      result.audioTrack = s.getAudioTracks()[0] || null;
    } catch (err) {
      result.audioError = err;
    }
  }
  if (wantVideo) {
    try {
      const s = await md.getUserMedia({ video: videoConstraints(videoDeviceId) });
      result.videoTrack = s.getVideoTracks()[0] || null;
    } catch (err) {
      result.videoError = err;
    }
  }
  return result;
}

export async function listDevices() {
  if (!navigator.mediaDevices?.enumerateDevices) return { audioInputs: [], videoInputs: [], audioOutputs: [] };
  const all = await navigator.mediaDevices.enumerateDevices();
  return {
    audioInputs: all.filter((d) => d.kind === 'audioinput' && d.deviceId),
    videoInputs: all.filter((d) => d.kind === 'videoinput' && d.deviceId),
    audioOutputs: all.filter((d) => d.kind === 'audiooutput' && d.deviceId),
  };
}

export async function acquireScreen() {
  const stream = await navigator.mediaDevices.getDisplayMedia({
    video: { frameRate: { ideal: 15, max: 30 }, width: { max: 1920 }, height: { max: 1080 } },
    audio: false,
  });
  const track = stream.getVideoTracks()[0];
  if (track && 'contentHint' in track) track.contentHint = 'detail';
  return track;
}

/** Sessiz bir ses track'i (mikrofon yoksa gönderilir). */
export function createSilentAudioTrack() {
  const ctx = getAudioContext();
  if (!ctx) return null;
  const dest = ctx.createMediaStreamDestination();
  const track = dest.stream.getAudioTracks()[0];
  track.__placeholder = true;
  return track;
}

/** Siyah bir video track'i (kamera yoksa / kapalıyken gönderilir). */
export function createBlackVideoTrack(width = 640, height = 360) {
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  const ctx2d = canvas.getContext('2d');
  const paint = () => {
    ctx2d.fillStyle = '#000';
    ctx2d.fillRect(0, 0, width, height);
  };
  paint();
  // Bazı tarayıcılar (Firefox) yeni kare çizilmezse akışı durdurur.
  const timer = setInterval(paint, 1000);
  const stream = canvas.captureStream(5);
  const track = stream.getVideoTracks()[0];
  track.__placeholder = true;
  const origStop = track.stop.bind(track);
  track.stop = () => {
    clearInterval(timer);
    origStop();
  };
  return track;
}

export function stopTrack(track) {
  try {
    track && track.readyState !== 'ended' && track.stop();
  } catch {
    /* yoksay */
  }
}

/** Kısa bir bildirim sesi (yeni sohbet mesajı, katılım vb.). */
export function playChime(type = 'message') {
  if (!settingsStore.get().sounds) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  const notes = type === 'join' ? [523.25, 783.99] : type === 'leave' ? [659.25, 440] : [880, 1174.66];
  notes.forEach((freq, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const t = now + i * 0.12;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.12, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.3);
  });
}

/** Hoparlör testi: kısa, hoş bir arpej melodisi. Süreyi (ms) döner. */
export function playTestMelody() {
  const ctx = getAudioContext();
  if (!ctx) return 0;
  const now = ctx.currentTime + 0.05;
  const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.5];
  const master = ctx.createGain();
  master.gain.value = 0.18;
  master.connect(ctx.destination);
  notes.forEach((f, i) => {
    const t = now + i * 0.16;
    [1, 2].forEach((mult, k) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = k ? 'sine' : 'triangle';
      osc.frequency.value = f * mult;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(k ? 0.15 : 0.6, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + (i === notes.length - 1 ? 0.9 : 0.35));
      osc.connect(g).connect(master);
      osc.start(t);
      osc.stop(t + 1);
    });
  });
  return notes.length * 160 + 900;
}

/** Bildirim / test seslerinin çıkacağı hoparlörü seç (destekleyen tarayıcılarda). */
export function setOutputDevice(deviceId) {
  const ctx = getAudioContext();
  if (ctx && typeof ctx.setSinkId === 'function') ctx.setSinkId(deviceId || '').catch(() => {});
}
