import { useEffect, useSyncExternalStore } from 'react';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { cx } from '../lib/utils';

// ───────────── Basit global bildirim (toast) sistemi ─────────────
let toasts = [];
const tl = new Set();
const emit = () => tl.forEach((l) => l());

export function toast(text, kind = 'info') {
  const id = Math.random().toString(36).slice(2);
  toasts = [...toasts.slice(-3), { id, text, kind }];
  emit();
  setTimeout(() => {
    toasts = toasts.filter((t) => t.id !== id);
    emit();
  }, 3800);
}

export function Toaster() {
  const list = useSyncExternalStore(
    (l) => (tl.add(l), () => tl.delete(l)),
    () => toasts,
  );
  return (
    <div className="pointer-events-none fixed bottom-20 left-1/2 z-[60] flex -translate-x-1/2 flex-col items-center gap-2 md:bottom-6">
      {list.map((t) => (
        <div key={t.id} className="pop-in flex items-center gap-2 rounded-lg bg-[#3c4043] px-4 py-3 text-sm text-white shadow-2xl">
          {t.kind === 'success' && <CheckCircle2 size={16} className="text-emerald-400" />}
          {t.kind === 'error' && <AlertTriangle size={16} className="text-amber-400" />}
          {t.kind === 'info' && <Info size={16} className="text-meet-blue" />}
          {t.text}
        </div>
      ))}
    </div>
  );
}

// ───────────── Modal ─────────────
export function Modal({ title, onClose, children, width = 'max-w-lg', footer }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={onClose}>
      <div
        className={cx('pop-in flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-2xl border border-white/10 bg-meet-surface shadow-2xl sm:rounded-2xl', width)}
        onMouseDown={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="flex items-center justify-between border-b border-white/5 px-6 py-4">
          <h2 className="text-lg font-medium text-white">{title}</h2>
          <button type="button" onClick={onClose} className="-mr-2 flex h-9 w-9 items-center justify-center rounded-full text-white/70 hover:bg-white/10" aria-label="Kapat">
            <X size={18} />
          </button>
        </div>
        <div className="thin-scroll flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-white/5 px-6 py-4">{footer}</div>}
      </div>
    </div>
  );
}

export function Btn({ variant = 'primary', className, children, ...props }) {
  return (
    <button
      type="button"
      {...props}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-40',
        variant === 'primary' && 'bg-meet-accent text-white shadow hover:brightness-110',
        variant === 'ghost' && 'text-meet-blue hover:bg-white/5',
        variant === 'outline' && 'border border-meet-border text-white hover:bg-white/5',
        variant === 'danger' && 'bg-meet-red text-white hover:brightness-110',
        variant === 'subtle' && 'bg-white/5 text-white hover:bg-white/10',
        className,
      )}
    >
      {children}
    </button>
  );
}

export function Card({ className, children, title, action, icon: Icon }) {
  return (
    <section className={cx('rounded-2xl border border-white/5 bg-meet-surface p-4 sm:p-5', className)}>
      {title && (
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-medium text-white/90">
            {Icon && <Icon size={16} className="text-meet-blue" />}
            {title}
          </h3>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Toggle({ checked, onChange, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cx('relative h-6 w-11 shrink-0 rounded-full transition', checked ? 'bg-meet-accent' : 'bg-white/20')}
    >
      <span className={cx('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all', checked ? 'left-[22px]' : 'left-0.5')} />
    </button>
  );
}

export function Alert({ children }) {
  return (
    <div className="flex items-start gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-left text-sm text-amber-100">
      <AlertTriangle size={18} className="mt-0.5 shrink-0 text-amber-400" />
      <span>{children}</span>
    </div>
  );
}

export const inputCls =
  'w-full rounded-lg border border-meet-border bg-meet-bg px-3 py-2.5 text-sm text-white outline-none placeholder:text-white/30 focus:border-meet-blue';
