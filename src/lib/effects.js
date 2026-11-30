// Sanal arka plan / bulanıklaştırma işlem hattı.
//
//  kamera track → <video> → (MediaPipe kişi segmentasyonu) → <canvas> → captureStream()
//
// Çıkan canvas track'i hem önizlemede gösterilir hem de PeerJS ile karşı tarafa
// gönderilir. Segmentasyon modeli yüklenemezse (eski tarayıcı, ağ) "basit mod"a
// geçilir: kişi, yumuşak kenarlı bir elips maskesiyle arka plandan ayrılır.

import { getBackgroundCanvas } from './backgrounds';

const SEG_W = 256;
const SEG_H = 144;
const FPS = 30;

// Arka plandaki sekmelerde requestAnimationFrame durur; Worker zamanlayıcısı durmaz.
function createTicker(fps, onTick) {
  try {
    const src = `let t=null;onmessage=e=>{clearInterval(t);if(e.data>0)t=setInterval(()=>postMessage(0),e.data)}`;
    const worker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
    worker.onmessage = onTick;
    worker.postMessage(1000 / fps);
    return () => worker.terminate();
  } catch {
    const id = setInterval(onTick, 1000 / fps);
    return () => clearInterval(id);
  }
}

let segmenterPromise = null;

/** MediaPipe ImageSegmenter'ı bir kez yükler (model + wasm siteyle birlikte barındırılır). */
function loadSegmenter() {
  if (!segmenterPromise) {
    segmenterPromise = (async () => {
      const { FilesetResolver, ImageSegmenter } = await import('@mediapipe/tasks-vision');
      const base = new URL('./', document.baseURI).href;
      const fileset = await FilesetResolver.forVisionTasks(`${base}mediapipe`);
      const make = (delegate) =>
        ImageSegmenter.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: `${base}models/selfie_segmenter.tflite`, delegate },
          runningMode: 'VIDEO',
          outputCategoryMask: false,
          outputConfidenceMasks: true,
        });
      try {
        return await make('GPU');
      } catch {
        return await make('CPU');
      }
    })().catch((err) => {
      console.warn('[effects] segmentasyon yüklenemedi, basit moda geçiliyor', err);
      segmenterPromise = null;
      throw err;
    });
  }
  return segmenterPromise;
}

export class BackgroundProcessor {
  constructor({ onEngine } = {}) {
    this.mode = 'none';
    this.engine = 'loading'; // 'loading' | 'ai' | 'basic'
    this.onEngine = onEngine;

    this.out = Object.assign(document.createElement('canvas'), { width: 1280, height: 720 });
    this.octx = this.out.getContext('2d');
    this.person = document.createElement('canvas');
    this.pctx = this.person.getContext('2d');
    this.seg = Object.assign(document.createElement('canvas'), { width: SEG_W, height: SEG_H });
    this.sctx = this.seg.getContext('2d', { willReadFrequently: true });
    this.mask = Object.assign(document.createElement('canvas'), { width: SEG_W, height: SEG_H });
    this.mctx = this.mask.getContext('2d');
    this.maskData = this.mctx.createImageData(SEG_W, SEG_H);
    this.prevMask = new Float32Array(SEG_W * SEG_H);
    this.tiny = Object.assign(document.createElement('canvas'), { width: 64, height: 36 });
    this.tctx = this.tiny.getContext('2d');
    this.ellipse = null;
    this.nextAllowed = 0;
    this.invert = null; // maske kutbu (bazı model sürümlerinde arka plan olasılığı döner)

    this.video = document.createElement('video');
    this.video.muted = true;
    this.video.playsInline = true;
    this.video.autoplay = true;

    // İlk kare çizilmeden track siyah kalmasın.
    this.octx.fillStyle = '#000';
    this.octx.fillRect(0, 0, this.out.width, this.out.height);
    this.track = this.out.captureStream(FPS).getVideoTracks()[0];
    this.stopTicker = createTicker(FPS, () => this._frame());

    loadSegmenter()
      .then((s) => {
        this.segmenter = s;
        this._setEngine('ai');
      })
      .catch(() => this._setEngine('basic'));
  }

  _setEngine(e) {
    this.engine = e;
    this.onEngine?.(e);
  }

  setSource(track) {
    this.source = track;
    this.video.srcObject = track ? new MediaStream([track]) : null;
    if (track) this.video.play().catch(() => {});
  }

  setMode(mode) {
    this.mode = mode;
  }

  stop() {
    this.stopTicker?.();
    this.video.srcObject = null;
    try {
      this.track.stop();
    } catch {
      /* yoksay */
    }
  }

  _resize(w, h) {
    if (this.out.width !== w || this.out.height !== h) {
      this.out.width = w;
      this.out.height = h;
      this.ellipse = null;
    }
    if (this.person.width !== w || this.person.height !== h) {
      this.person.width = w;
      this.person.height = h;
    }
  }

  _ellipseMask() {
    if (this.ellipse) return this.ellipse;
    const c = Object.assign(document.createElement('canvas'), { width: SEG_W, height: SEG_H });
    const ctx = c.getContext('2d');
    ctx.save();
    ctx.translate(SEG_W / 2, SEG_H * 0.62);
    ctx.scale(1, 1.35);
    const g = ctx.createRadialGradient(0, 0, SEG_W * 0.12, 0, 0, SEG_W * 0.3);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-SEG_W, -SEG_H, SEG_W * 2, SEG_H * 2);
    ctx.restore();
    this.ellipse = c;
    return c;
  }

  _aiMask() {
    const v = this.video;
    this.sctx.drawImage(v, 0, 0, SEG_W, SEG_H);
    let result;
    try {
      result = this.segmenter.segmentForVideo(this.seg, performance.now());
    } catch (err) {
      console.warn('[effects] segmentasyon hatası', err);
      this.segmenter = null;
      this._setEngine('basic');
      return this._ellipseMask();
    }
    const masks = result?.confidenceMasks || [];
    const m = masks[masks.length > 1 ? 1 : 0];
    if (!m) {
      result?.close?.();
      return this._ellipseMask();
    }
    const data = m.getAsFloat32Array();
    // Kutup tespiti: kişi genelde alt-ortadadır, üst köşeler arka plandır.
    if (this.invert === null || Math.random() < 0.01) {
      const at = (x, y) => data[Math.floor(y * SEG_H) * SEG_W + Math.floor(x * SEG_W)] || 0;
      const center = (at(0.5, 0.7) + at(0.45, 0.8) + at(0.55, 0.8)) / 3;
      const corners = (at(0.04, 0.05) + at(0.96, 0.05)) / 2;
      if (Math.abs(center - corners) > 0.3) this.invert = center < corners;
    }
    const inv = this.invert === true;
    const px = this.maskData.data;
    const prev = this.prevMask;
    for (let i = 0; i < data.length; i++) {
      let c = inv ? 1 - data[i] : data[i];
      c = prev[i] * 0.45 + c * 0.55; // titremeyi azalt
      prev[i] = c;
      // Kenarı keskinleştir
      const a = Math.min(1, Math.max(0, (c - 0.35) / 0.35));
      px[i * 4 + 3] = a * 255;
    }
    result.close?.();
    this.mctx.putImageData(this.maskData, 0, 0);
    return this.mask;
  }

  _drawBackground(W, H) {
    const ctx = this.octx;
    if (this.mode === 'blur') {
      // Küçült-büyüt bulanıklığı (Safari dahil her yerde çalışır)
      this.tctx.drawImage(this.video, 0, 0, this.tiny.width, this.tiny.height);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(this.tiny, 0, 0, W, H);
    } else {
      const bg = getBackgroundCanvas(this.mode);
      // "cover" ölçekleme
      const s = Math.max(W / bg.width, H / bg.height);
      const bw = bg.width * s;
      const bh = bg.height * s;
      ctx.drawImage(bg, (W - bw) / 2, (H - bh) / 2, bw, bh);
    }
  }

  _frame() {
    // Uyarlanabilir bütçe: bir kare ne kadar sürdüyse en az o kadar boş bekle
    // (ana iş parçacığının en fazla ~%50'si). Yavaş cihazlarda FPS düşer, arayüz donmaz.
    const t0 = performance.now();
    if (t0 < this.nextAllowed) return;
    this._render();
    const t1 = performance.now();
    this.nextAllowed = t1 + (t1 - t0);
  }

  _render() {
    const v = this.video;
    if (!this.source || v.readyState < 2 || !v.videoWidth) return;
    const W = v.videoWidth;
    const H = v.videoHeight;
    this._resize(W, H);
    const ctx = this.octx;

    if (this.mode === 'none') {
      ctx.drawImage(v, 0, 0, W, H);
      return;
    }

    // Segmentasyon en fazla ~15 FPS; aradaki karelerde son maske yeniden kullanılır.
    let mask;
    if (!this.segmenter) mask = this._ellipseMask();
    else if (performance.now() - (this.lastSeg || 0) > 66 || !this.hasMask) {
      mask = this._aiMask();
      this.lastSeg = performance.now();
      this.hasMask = mask === this.mask;
    } else mask = this.mask;

    // 1) Kişi katmanı = kare ∩ maske
    const p = this.pctx;
    p.globalCompositeOperation = 'source-over';
    p.clearRect(0, 0, W, H);
    p.drawImage(v, 0, 0, W, H);
    p.globalCompositeOperation = 'destination-in';
    p.imageSmoothingQuality = 'high';
    p.drawImage(mask, 0, 0, W, H);
    p.globalCompositeOperation = 'source-over';

    // 2) Arka plan + kişi
    this._drawBackground(W, H);
    ctx.drawImage(this.person, 0, 0);
  }
}
