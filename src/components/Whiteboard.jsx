import { useEffect, useRef, useState } from 'react';
import { Download, Eraser, Pencil, Trash2, X } from 'lucide-react';
import { WB_H, WB_W, drawStroke } from '../lib/whiteboard';
import { cx } from '../lib/utils';

const COLORS = ['#202124', '#ea4335', '#fbbc04', '#34a853', '#1a73e8', '#a142f4', '#ff6d01'];
const SIZES = [3, 6, 12, 24];

function rid() {
  return Math.random().toString(36).slice(2, 10);
}

/**
 * Tam ekran ortak beyaz tahta.
 *  model: WhiteboardModel (odada yaşar, kapansa bile çizimler korunur)
 *  send:  (op) => tüm katılımcılara gönder
 */
export default function Whiteboard({ model, send, onClose }) {
  const canvasRef = useRef(null);
  const [color, setColor] = useState(COLORS[0]);
  const [size, setSize] = useState(SIZES[1]);
  const [eraser, setEraser] = useState(false);
  const drawing = useRef(null); // { id, pending: [] }

  // Model → canvas
  useEffect(() => {
    const ctx = canvasRef.current.getContext('2d');
    const redraw = () => {
      ctx.clearRect(0, 0, WB_W, WB_H);
      model.strokes.forEach((s) => drawStroke(ctx, s));
    };
    redraw();
    return model.on((e) => {
      if (e.op === 'clear' || e.op === 'redraw') redraw();
      else if (e.op === 'begin') drawStroke(ctx, e.stroke);
      else if (e.op === 'pts') drawStroke(ctx, e.stroke, e.from);
    });
  }, [model]);

  // Bekleyen noktaları ~30 ms'de bir toplu gönder (ağ trafiğini azaltır).
  useEffect(() => {
    const t = setInterval(() => {
      const d = drawing.current;
      if (d && d.pending.length) {
        send({ op: 'pts', id: d.id, pts: d.pending });
        d.pending = [];
      }
    }, 30);
    return () => clearInterval(t);
  }, [send]);

  const point = (e) => {
    const r = canvasRef.current.getBoundingClientRect();
    return [Math.round(((e.clientX - r.left) / r.width) * 10000) / 10000, Math.round(((e.clientY - r.top) / r.height) * 10000) / 10000];
  };

  const onDown = (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const id = rid();
    const op = { op: 'begin', id, color, size: eraser ? size * 3 : size, eraser, pts: point(e) };
    model.apply(op);
    send(op);
    drawing.current = { id, pending: [] };
  };

  const onMove = (e) => {
    const d = drawing.current;
    if (!d) return;
    const events = e.nativeEvent.getCoalescedEvents?.() || [e.nativeEvent];
    const pts = [];
    for (const ev of events) pts.push(...point(ev));
    model.apply({ op: 'pts', id: d.id, pts });
    d.pending.push(...pts);
  };

  const onUp = () => {
    const d = drawing.current;
    if (d?.pending.length) send({ op: 'pts', id: d.id, pts: d.pending });
    drawing.current = null;
  };

  const clear = () => {
    model.apply({ op: 'clear' });
    send({ op: 'clear' });
  };

  const download = () => {
    const out = Object.assign(document.createElement('canvas'), { width: WB_W, height: WB_H });
    const ctx = out.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, WB_W, WB_H);
    ctx.drawImage(canvasRef.current, 0, 0);
    const a = document.createElement('a');
    a.href = out.toDataURL('image/png');
    a.download = `beyaz-tahta-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.png`;
    a.click();
  };

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-xl bg-[#2a2d31]">
      <canvas
        ref={canvasRef}
        width={WB_W}
        height={WB_H}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        className="max-h-full max-w-full touch-none rounded-lg bg-white shadow-2xl"
        style={{ aspectRatio: `${WB_W}/${WB_H}`, cursor: eraser ? 'cell' : 'crosshair' }}
        aria-label="Ortak beyaz tahta"
      />

      {/* Araç çubuğu */}
      <div className="absolute left-1/2 top-3 flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-center gap-1 overflow-x-auto rounded-2xl border border-black/5 bg-white/95 p-1.5 text-[#202124] shadow-xl backdrop-blur">
        <ToolBtn active={!eraser} onClick={() => setEraser(false)} title="Kalem">
          <Pencil size={17} />
        </ToolBtn>
        <ToolBtn active={eraser} onClick={() => setEraser(true)} title="Silgi">
          <Eraser size={17} />
        </ToolBtn>
        <span className="mx-1 h-6 w-px bg-black/10" />
        {COLORS.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => (setColor(c), setEraser(false))}
            title={c}
            aria-label={`Renk ${c}`}
            className={cx('h-7 w-7 shrink-0 rounded-full border-2 transition', color === c && !eraser ? 'scale-110 border-meet-accent' : 'border-white shadow')}
            style={{ background: c }}
          />
        ))}
        <span className="mx-1 h-6 w-px bg-black/10" />
        {SIZES.map((s) => (
          <ToolBtn key={s} active={size === s} onClick={() => setSize(s)} title={`Kalınlık ${s}px`}>
            <span className="rounded-full bg-current" style={{ width: Math.min(18, s / 1.3 + 3), height: Math.min(18, s / 1.3 + 3) }} />
          </ToolBtn>
        ))}
        <span className="mx-1 h-6 w-px bg-black/10" />
        <ToolBtn onClick={clear} title="Tahtayı Temizle">
          <Trash2 size={17} />
        </ToolBtn>
        <ToolBtn onClick={download} title="PNG Olarak İndir">
          <Download size={17} />
        </ToolBtn>
        <ToolBtn onClick={onClose} title="Beyaz tahtayı kapat">
          <X size={17} />
        </ToolBtn>
      </div>
    </div>
  );
}

function ToolBtn({ active, onClick, title, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={title}
      aria-pressed={!!active}
      className={cx('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition', active ? 'bg-meet-accent text-white' : 'hover:bg-black/5')}
    >
      {children}
    </button>
  );
}
