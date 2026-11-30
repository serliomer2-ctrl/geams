// Sanal arka plan görselleri — tamamen kodla çizilir (harici görsel yok).

function softBlur(canvas, factor = 6) {
  // Alan derinliği hissi: küçült → büyüt (tüm tarayıcılarda çalışan ucuz bulanıklık)
  const w = canvas.width;
  const h = canvas.height;
  const small = Object.assign(document.createElement('canvas'), { width: Math.max(1, w / factor), height: Math.max(1, h / factor) });
  const sctx = small.getContext('2d');
  sctx.imageSmoothingQuality = 'high';
  sctx.drawImage(canvas, 0, 0, small.width, small.height);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(small, 0, 0, w, h);
}

function drawOffice(ctx, w, h) {
  // Duvar
  let g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#e9e4dc');
  g.addColorStop(1, '#d6cfc4');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Büyük pencere (sağ) + şehir silueti
  const wx = w * 0.52;
  const wy = h * 0.1;
  const ww = w * 0.42;
  const wh = h * 0.62;
  g = ctx.createLinearGradient(0, wy, 0, wy + wh);
  g.addColorStop(0, '#9cc7ec');
  g.addColorStop(1, '#dcecf8');
  ctx.fillStyle = g;
  ctx.fillRect(wx, wy, ww, wh);
  const rnd = mulberry(7);
  for (let x = wx; x < wx + ww; ) {
    const bw = ww * (0.06 + rnd() * 0.08);
    const bh = wh * (0.25 + rnd() * 0.5);
    ctx.fillStyle = `rgba(${90 + rnd() * 40}, ${115 + rnd() * 40}, ${150 + rnd() * 40}, 0.85)`;
    ctx.fillRect(x, wy + wh - bh, bw, bh);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    for (let yy = wy + wh - bh + 8; yy < wy + wh - 6; yy += 14)
      for (let xx = x + 5; xx < x + bw - 6; xx += 10) if (rnd() > 0.45) ctx.fillRect(xx, yy, 4, 6);
    x += bw + 2;
  }
  ctx.strokeStyle = '#f7f5f2';
  ctx.lineWidth = w * 0.012;
  ctx.strokeRect(wx, wy, ww, wh);
  ctx.beginPath();
  ctx.moveTo(wx + ww / 2, wy);
  ctx.lineTo(wx + ww / 2, wy + wh);
  ctx.moveTo(wx, wy + wh * 0.45);
  ctx.lineTo(wx + ww, wy + wh * 0.45);
  ctx.stroke();

  // Kitaplık (sol)
  const bx = w * 0.04;
  const bwid = w * 0.2;
  ctx.fillStyle = '#8b6a4a';
  ctx.fillRect(bx, h * 0.12, bwid, h * 0.88);
  const colors = ['#c0392b', '#2e86de', '#27ae60', '#f39c12', '#8e44ad', '#34495e', '#e67e22', '#16a085'];
  for (let s = 0; s < 4; s++) {
    const sy = h * (0.16 + s * 0.2);
    ctx.fillStyle = '#6d5038';
    ctx.fillRect(bx, sy + h * 0.16, bwid, h * 0.018);
    let x = bx + 8;
    while (x < bx + bwid - 14) {
      const bkw = 8 + rnd() * 12;
      const bkh = h * (0.1 + rnd() * 0.05);
      ctx.fillStyle = colors[Math.floor(rnd() * colors.length)];
      ctx.fillRect(x, sy + h * 0.16 - bkh, bkw, bkh);
      x += bkw + 2;
    }
  }

  // Bitki
  const px = w * 0.4;
  const py = h * 0.78;
  ctx.fillStyle = '#f2efe9';
  ctx.beginPath();
  ctx.moveTo(px - 34, py);
  ctx.lineTo(px + 34, py);
  ctx.lineTo(px + 26, py + 70);
  ctx.lineTo(px - 26, py + 70);
  ctx.fill();
  for (let i = 0; i < 14; i++) {
    const a = -Math.PI / 2 + (rnd() - 0.5) * 2.2;
    const len = 60 + rnd() * 70;
    ctx.fillStyle = i % 2 ? '#2f7d4a' : '#3f9a5c';
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(a + Math.PI / 2);
    ctx.beginPath();
    ctx.ellipse(0, -len / 2, 12, len / 2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Sarkıt lamba
  ctx.strokeStyle = '#555';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(w * 0.32, 0);
  ctx.lineTo(w * 0.32, h * 0.12);
  ctx.stroke();
  ctx.fillStyle = '#2d2d2d';
  ctx.beginPath();
  ctx.moveTo(w * 0.32 - 40, h * 0.18);
  ctx.lineTo(w * 0.32 + 40, h * 0.18);
  ctx.lineTo(w * 0.32 + 14, h * 0.12);
  ctx.lineTo(w * 0.32 - 14, h * 0.12);
  ctx.fill();
  g = ctx.createRadialGradient(w * 0.32, h * 0.2, 4, w * 0.32, h * 0.3, h * 0.35);
  g.addColorStop(0, 'rgba(255,236,190,0.55)');
  g.addColorStop(1, 'rgba(255,236,190,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

function drawCafe(ctx, w, h) {
  let g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#3b2618');
  g.addColorStop(1, '#22150d');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Tuğla duvar
  const rnd = mulberry(11);
  const bh = h / 18;
  const bw = w / 10;
  for (let r = 0; r < 18; r++) {
    const off = r % 2 ? bw / 2 : 0;
    for (let c = -1; c < 11; c++) {
      const shade = 70 + rnd() * 35;
      ctx.fillStyle = `rgb(${shade + 40}, ${shade * 0.55}, ${shade * 0.38})`;
      ctx.fillRect(c * bw + off + 2, r * bh + 2, bw - 4, bh - 4);
    }
  }
  ctx.fillStyle = 'rgba(20,10,5,0.45)';
  ctx.fillRect(0, 0, w, h);

  // Kara tahta menü
  ctx.fillStyle = '#5b3a22';
  ctx.fillRect(w * 0.06, h * 0.14, w * 0.26, h * 0.42);
  ctx.fillStyle = '#1f2a24';
  ctx.fillRect(w * 0.075, h * 0.165, w * 0.23, h * 0.37);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = `${Math.round(h * 0.05)}px Georgia, serif`;
  ctx.fillText('MENÜ', w * 0.14, h * 0.24);
  ctx.font = `${Math.round(h * 0.028)}px Georgia, serif`;
  ['Espresso', 'Latte', 'Türk Kahvesi', 'Filtre'].forEach((t, i) => ctx.fillText(t, w * 0.1, h * (0.31 + i * 0.055)));

  // Raf + fincanlar
  ctx.fillStyle = '#6b4428';
  ctx.fillRect(w * 0.55, h * 0.42, w * 0.4, h * 0.025);
  for (let i = 0; i < 6; i++) {
    const cx = w * 0.58 + i * w * 0.06;
    ctx.fillStyle = i % 2 ? '#f4efe6' : '#c9b8a2';
    ctx.fillRect(cx, h * 0.36, w * 0.035, h * 0.06);
    ctx.strokeStyle = ctx.fillStyle;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx + w * 0.04, h * 0.39, h * 0.015, -Math.PI / 2, Math.PI / 2);
    ctx.stroke();
  }

  // Bokeh ışık zinciri
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 26; i++) {
    const x = (i / 25) * w;
    const y = h * 0.08 + Math.sin(i * 0.55) * h * 0.05 + rnd() * h * 0.02;
    const r = h * (0.03 + rnd() * 0.035);
    g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(255,214,140,0.85)');
    g.addColorStop(0.5, 'rgba(255,170,80,0.35)');
    g.addColorStop(1, 'rgba(255,150,60,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';
}

function mulberry(a) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const cache = new Map();

/** 1280x720 arka plan canvas'ı (önbellekli). */
export function getBackgroundCanvas(kind) {
  if (cache.has(kind)) return cache.get(kind);
  const c = Object.assign(document.createElement('canvas'), { width: 1280, height: 720 });
  const ctx = c.getContext('2d');
  if (kind === 'office') drawOffice(ctx, c.width, c.height);
  else if (kind === 'cafe') drawCafe(ctx, c.width, c.height);
  softBlur(c, kind === 'cafe' ? 4 : 3);
  cache.set(kind, c);
  return c;
}

const thumbCache = new Map();
export function getBackgroundThumb(kind) {
  if (thumbCache.has(kind)) return thumbCache.get(kind);
  const src = getBackgroundCanvas(kind);
  const t = Object.assign(document.createElement('canvas'), { width: 192, height: 108 });
  t.getContext('2d').drawImage(src, 0, 0, t.width, t.height);
  const url = t.toDataURL('image/jpeg', 0.8);
  thumbCache.set(kind, url);
  return url;
}
