// Ortak beyaz tahta durumu. Koordinatlar 0..1 aralığında normalize edilir;
// böylece farklı ekran boyutlarındaki katılımcılar aynı çizimi görür.
//
// İşlemler (PeerJS veri kanalından { type: 'wb', ...op } olarak gider):
//   { op: 'begin', id, color, size, eraser, pts: [x, y] }
//   { op: 'pts',   id, pts: [x1, y1, x2, y2, ...] }
//   { op: 'clear' }
//   { op: 'sync',  strokes: [...] }   ← yeni katılana mevcut tahta
//   { op: 'open' }                     ← "beyaz tahtayı paylaştı"

export const WB_W = 1920;
export const WB_H = 1080;

export class WhiteboardModel {
  constructor() {
    this.strokes = [];
    this.byId = new Map();
    this.listeners = new Set();
  }

  on(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** İşlemi uygular; değişiklik varsa dinleyicilere bildirir. */
  apply(op) {
    if (!op || typeof op !== 'object') return;
    switch (op.op) {
      case 'begin': {
        if (this.byId.has(op.id) || !Array.isArray(op.pts)) return;
        const s = {
          id: String(op.id),
          color: /^#[0-9a-f]{6}$/i.test(op.color) ? op.color : '#202124',
          size: Math.min(80, Math.max(1, Number(op.size) || 4)),
          eraser: !!op.eraser,
          pts: op.pts.slice(0, 2).map(clamp01),
        };
        this.strokes.push(s);
        this.byId.set(s.id, s);
        this._emit({ op: 'begin', stroke: s });
        break;
      }
      case 'pts': {
        const s = this.byId.get(op.id);
        if (!s || !Array.isArray(op.pts)) return;
        const from = s.pts.length;
        for (const v of op.pts.slice(0, 2000)) s.pts.push(clamp01(v));
        this._emit({ op: 'pts', stroke: s, from: from - 2 });
        break;
      }
      case 'clear':
        this.strokes = [];
        this.byId.clear();
        this._emit({ op: 'clear' });
        break;
      case 'sync':
        if (!Array.isArray(op.strokes) || this.strokes.length) return; // sadece boş tahtaya
        for (const st of op.strokes.slice(0, 5000)) {
          this.apply({ op: 'begin', ...st, pts: (st.pts || []).slice(0, 2) });
          this.apply({ op: 'pts', id: st.id, pts: (st.pts || []).slice(2) });
        }
        this._emit({ op: 'redraw' });
        break;
      default:
        break;
    }
  }

  _emit(e) {
    this.listeners.forEach((l) => l(e));
  }

  serialize() {
    return this.strokes.map((s) => ({ id: s.id, color: s.color, size: s.size, eraser: s.eraser, pts: s.pts }));
  }
}

function clamp01(v) {
  const n = Number(v) || 0;
  return Math.round(Math.min(1, Math.max(0, n)) * 10000) / 10000;
}

/** Bir çizginin [from..] noktalarını canvas'a çizer. */
export function drawStroke(ctx, s, from = 0) {
  const p = s.pts;
  if (p.length < 2) return;
  ctx.save();
  ctx.globalCompositeOperation = s.eraser ? 'destination-out' : 'source-over';
  ctx.strokeStyle = s.color;
  ctx.fillStyle = s.color;
  ctx.lineWidth = s.size;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const start = Math.max(0, from - (from % 2));
  if (p.length === 2 || (start === 0 && p.length <= 2)) {
    ctx.beginPath();
    ctx.arc(p[0] * WB_W, p[1] * WB_H, s.size / 2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.moveTo(p[start] * WB_W, p[start + 1] * WB_H);
    for (let i = start + 2; i < p.length; i += 2) ctx.lineTo(p[i] * WB_W, p[i + 1] * WB_H);
    ctx.stroke();
  }
  ctx.restore();
}
