// Kamera / mikrofon / ekran erişimi ve "yer tutucu" (placeholder) track'ler.
//
// Neden yer tutucu? WebRTC bağlantısında her zaman 1 ses + 1 video gönderici
// (RTCRtpSender) olsun istiyoruz. Böylece kamerası olmayan biri bile sonradan
// ekran paylaşabilir veya kamerayı açabilir: sadece replaceTrack() çağırırız,
// yeniden müzakere (renegotiation) gerekmez.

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

function videoConstraints(deviceId) {
  return {
    width: { ideal: 1280 },
    height: { ideal: 720 },
    frameRate: { ideal: 30, max: 30 },
    ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: 'user' }),
  };
}

/**
 * Kamera + mikrofon almayı dener, olmazsa kademeli olarak geri çekilir:
 *   ses+görüntü → sadece ses → sadece görüntü → hiçbiri
 * Asla exception fırlatmaz; uygulama her durumda çalışmaya devam eder.
 */
export async function acquireMedia({ audioDeviceId, videoDeviceId, wantAudio = true, wantVideo = true } = {}) {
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
