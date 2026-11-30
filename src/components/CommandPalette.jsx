import { useEffect, useMemo, useRef, useState } from 'react';
import { CornerDownLeft, Search } from 'lucide-react';
import { cx } from '../lib/utils';

const norm = (s) =>
  s
    .toLocaleLowerCase('tr')
    .replace(/[çğıöşü]/g, (c) => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u' })[c]);

/** Basit bulanık eşleşme: tüm sorgu kelimeleri başlıkta/anahtar kelimelerde geçmeli. */
function score(cmd, q) {
  if (!q) return 1;
  const hay = norm(`${cmd.title} ${cmd.keywords || ''} ${cmd.group}`);
  const words = norm(q).split(/\s+/).filter(Boolean);
  let sc = 0;
  for (const w of words) {
    const i = hay.indexOf(w);
    if (i < 0) return 0;
    sc += i === 0 ? 3 : hay[i - 1] === ' ' ? 2 : 1;
  }
  return sc;
}

/**
 * Spotlight tarzı komut paleti (Ctrl/⌘ + K).
 * commands: [{ id, title, group, icon, keywords, hint, run }]
 */
export default function CommandPalette({ commands, enabled = true }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const listRef = useRef(null);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        if (!enabled) return;
        e.preventDefault();
        setOpen((o) => !o);
        setQ('');
        setSel(0);
      } else if (e.key === 'Escape') setOpen(false);
    };
    const onOpen = () => enabled && (setOpen(true), setQ(''), setSel(0));
    window.addEventListener('keydown', onKey);
    window.addEventListener('geams:palette', onOpen);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('geams:palette', onOpen);
    };
  }, [enabled]);

  const results = useMemo(
    () =>
      commands
        .map((c, i) => ({ c, s: score(c, q), i }))
        .filter((x) => x.s > 0)
        .sort((a, b) => (q ? b.s - a.s : 0) || a.i - b.i)
        .map((x) => x.c)
        .slice(0, 40),
    [commands, q],
  );

  useEffect(() => setSel(0), [q]);
  useEffect(() => {
    listRef.current?.querySelector(`[data-idx="${sel}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [sel]);

  if (!open || !enabled) return null;

  const run = (cmd) => {
    setOpen(false);
    setTimeout(() => cmd.run(), 0);
  };

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSel((s) => Math.min(results.length - 1, s + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSel((s) => Math.max(0, s - 1));
    } else if (e.key === 'Enter' && results[sel]) {
      e.preventDefault();
      run(results[sel]);
    }
  };

  let lastGroup = null;
  return (
    <div className="fixed inset-0 z-[70] flex items-start justify-center bg-black/55 px-3 pt-[12vh] backdrop-blur-sm" onMouseDown={() => setOpen(false)}>
      <div
        className="pop-in w-full max-w-xl overflow-hidden rounded-2xl border border-white/10 bg-[#1b1d20]/95 shadow-[0_30px_100px_-20px_rgba(0,0,0,0.8)] backdrop-blur-xl"
        onMouseDown={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Komut paleti"
      >
        <div className="flex items-center gap-3 border-b border-white/10 px-4">
          <Search size={18} className="text-white/40" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Bir komut yazın… (örn. toplantı, takvim, tema)"
            className="flex-1 bg-transparent py-4 text-[15px] text-white outline-none placeholder:text-white/35"
            aria-label="Komut ara"
          />
          <kbd className="rounded-md border border-white/15 px-1.5 py-0.5 font-mono text-[11px] text-white/45">ESC</kbd>
        </div>
        <div ref={listRef} className="thin-scroll max-h-[55vh] overflow-y-auto p-2">
          {results.length === 0 && <p className="px-3 py-8 text-center text-sm text-white/40">"{q}" için komut bulunamadı</p>}
          {results.map((c, idx) => {
            const header = c.group !== lastGroup;
            lastGroup = c.group;
            const Icon = c.icon;
            return (
              <div key={c.id}>
                {header && !q && <div className="px-3 pb-1 pt-3 text-[11px] font-medium uppercase tracking-wider text-white/35">{c.group}</div>}
                <button
                  type="button"
                  data-idx={idx}
                  onMouseEnter={() => setSel(idx)}
                  onClick={() => run(c)}
                  className={cx('flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition', idx === sel ? 'bg-meet-accent/25 text-white' : 'text-white/80')}
                >
                  {Icon && (
                    <span className={cx('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', idx === sel ? 'bg-meet-accent text-white' : 'bg-white/5 text-white/60')}>
                      <Icon size={16} />
                    </span>
                  )}
                  <span className="flex-1 truncate">{c.title}</span>
                  {c.hint && <span className="shrink-0 text-xs text-white/35">{c.hint}</span>}
                  {idx === sel && <CornerDownLeft size={14} className="shrink-0 text-white/40" />}
                </button>
              </div>
            );
          })}
        </div>
        <div className="flex items-center gap-4 border-t border-white/10 px-4 py-2 text-[11px] text-white/35">
          <span>↑↓ gezin</span>
          <span>↵ çalıştır</span>
          <span className="ml-auto">
            <kbd className="font-mono">Ctrl</kbd> + <kbd className="font-mono">K</kbd> aç/kapat
          </span>
        </div>
      </div>
    </div>
  );
}

/** Ana Menü / Toplantı bileşenlerine komut gönder. */
export function sendCommand(name, extra = {}) {
  window.dispatchEvent(new CustomEvent('geams:command', { detail: { name, ...extra } }));
}
