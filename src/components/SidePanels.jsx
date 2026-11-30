import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Download, FileText, Hand, Mic, MicOff, MonitorUp, Paperclip, SendHorizontal, UserPlus, X } from 'lucide-react';
import { cx, formatTime } from '../lib/utils';
import { Avatar } from './Media';

function PanelShell({ title, onClose, children }) {
  return (
    <aside className="pop-in fixed inset-0 z-40 flex flex-col bg-white text-[#202124] md:static md:inset-auto md:z-auto md:my-2 md:mr-2 md:w-[360px] md:shrink-0 md:rounded-xl">
      <div className="flex items-center justify-between px-5 py-4">
        <h2 className="text-lg font-normal">{title}</h2>
        <button type="button" onClick={onClose} className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-black/5" aria-label="Kapat">
          <X size={20} />
        </button>
      </div>
      {children}
    </aside>
  );
}

export function formatBytes(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

function FileBubble({ m }) {
  const f = m.file;
  const isImage = f.mime?.startsWith('image/') && f.url;
  const pct = Math.round((f.progress || 0) * 100);
  return (
    <div className="mt-1 max-w-full overflow-hidden rounded-xl border border-[#dadce0] bg-[#f8f9fa]">
      {isImage && (
        <a href={f.url} target="_blank" rel="noreferrer" className="block bg-[#e8eaed]">
          <img src={f.url} alt={f.name} className="max-h-44 w-full object-contain" />
        </a>
      )}
      <div className="flex items-center gap-3 p-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-meet-accent/15 text-meet-accent">
          <FileText size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium text-[#202124]" title={f.name}>{f.name}</div>
          <div className="text-xs text-[#5f6368]">
            {formatBytes(f.size)}
            {!f.done && ` · ${m.mine ? 'gönderiliyor' : 'alınıyor'} %${pct}`}
            {f.done && f.error && ' · eksik alındı'}
          </div>
          {!f.done && (
            <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-[#dadce0]">
              <div className="h-full rounded-full bg-meet-accent transition-all" style={{ width: `${pct}%` }} />
            </div>
          )}
        </div>
        {f.url && (
          <a href={f.url} download={f.name} className="flex shrink-0 items-center gap-1 rounded-full bg-meet-accent px-3 py-1.5 text-xs font-medium text-white hover:brightness-110" aria-label={`${f.name} indir`}>
            <Download size={14} /> İndir
          </a>
        )}
      </div>
    </div>
  );
}

export function ChatPanel({ messages, onSend, onSendFiles, onClose }) {
  const [text, setText] = useState('');
  const [dragging, setDragging] = useState(false);
  const listRef = useRef(null);
  const fileRef = useRef(null);
  const dragDepth = useRef(0);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  const submit = (e) => {
    e.preventDefault();
    const t = text.trim();
    if (!t) return;
    onSend(t);
    setText('');
  };

  const dropProps = {
    onDragEnter: (e) => {
      if (![...e.dataTransfer.types].includes('Files')) return;
      e.preventDefault();
      dragDepth.current++;
      setDragging(true);
    },
    onDragOver: (e) => e.preventDefault(),
    onDragLeave: () => {
      dragDepth.current = Math.max(0, dragDepth.current - 1);
      if (!dragDepth.current) setDragging(false);
    },
    onDrop: (e) => {
      e.preventDefault();
      dragDepth.current = 0;
      setDragging(false);
      if (e.dataTransfer.files?.length) onSendFiles([...e.dataTransfer.files]);
    },
  };

  return (
    <PanelShell title="Toplantı içi mesajlar" onClose={onClose}>
      <div className="relative flex min-h-0 flex-1 flex-col" {...dropProps}>
        <div className="mx-4 rounded-lg bg-[#f1f3f4] px-4 py-3 text-xs leading-relaxed text-[#5f6368]">
          Mesajlar ve dosyalar doğrudan katılımcılar arasında (P2P) iletilir, hiçbir sunucuda saklanmaz. Dosya göndermek için 📎 simgesine tıklayın veya buraya sürükleyin.
        </div>
        <div ref={listRef} className="thin-scroll mt-2 flex-1 space-y-4 overflow-y-auto px-5 py-3">
          {messages.length === 0 && <p className="pt-10 text-center text-sm text-[#80868b]">Henüz mesaj yok</p>}
          {messages.map((m, i) => {
            const prev = messages[i - 1];
            const grouped = prev && prev.from === m.from && m.ts - prev.ts < 60_000;
            return (
              <div key={m.id} className={cx(grouped && '-mt-3')}>
                {!grouped && (
                  <div className="mb-0.5 flex items-baseline gap-2">
                    <span className="text-sm font-medium">{m.mine ? 'Siz' : m.name}</span>
                    <span className="text-xs text-[#5f6368]">{formatTime(m.ts)}</span>
                  </div>
                )}
                {m.file ? <FileBubble m={m} /> : <p className="whitespace-pre-wrap break-words text-sm text-[#3c4043]">{m.text}</p>}
              </div>
            );
          })}
        </div>
        <form onSubmit={submit} className="m-3 flex items-center gap-1 rounded-full bg-[#f1f3f4] py-1 pl-1 pr-1">
          <button type="button" onClick={() => fileRef.current?.click()} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#5f6368] hover:bg-black/5" aria-label="Dosya ekle" title="Dosya ekle (en fazla 50 MB)">
            <Paperclip size={19} />
          </button>
          <input
            ref={fileRef}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) onSendFiles([...e.target.files]);
              e.target.value = '';
            }}
          />
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Herkese mesaj gönderin"
            autoFocus
            maxLength={2000}
            className="min-w-0 flex-1 bg-transparent py-2 text-sm outline-none placeholder:text-[#5f6368]"
          />
          <button type="submit" disabled={!text.trim()} className="flex h-10 w-10 items-center justify-center rounded-full text-meet-accent hover:bg-black/5 disabled:text-[#bdc1c6]" aria-label="Gönder">
            <SendHorizontal size={20} />
          </button>
        </form>
        {dragging && (
          <div className="pointer-events-none absolute inset-2 flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-meet-accent bg-white/90 text-meet-accent">
            <Paperclip size={28} />
            <span className="text-sm font-medium">Dosyayı göndermek için bırakın</span>
          </div>
        )}
      </div>
    </PanelShell>
  );
}

export function PeoplePanel({ me, participants, onClose, onCopyLink, copied, onLowerHand }) {
  const everyone = [me, ...participants];
  const raised = everyone.filter((p) => p.state.hand).sort((a, b) => a.state.handTs - b.state.handTs);

  return (
    <PanelShell title="Kişiler" onClose={onClose}>
      <div className="px-4">
        <button
          type="button"
          onClick={onCopyLink}
          className="flex w-full items-center justify-center gap-2 rounded-full bg-meet-accent px-4 py-2.5 text-sm font-medium text-white hover:brightness-95"
        >
          {copied ? <Check size={18} /> : <UserPlus size={18} />}
          {copied ? 'Davet linki kopyalandı' : 'Kişi ekle (davet linkini kopyala)'}
        </button>
      </div>

      <div className="thin-scroll mt-4 flex-1 overflow-y-auto px-2 pb-4">
        {raised.length > 0 && (
          <Section title="El kaldıranlar" count={raised.length}>
            {raised.map((p, i) => (
              <Row key={`h-${p.id}`} p={p} isMe={p.id === me.id}>
                <span className="text-xs text-[#5f6368]">{i + 1}.</span>
                <button
                  type="button"
                  onClick={() => onLowerHand(p.id)}
                  className="rounded-full px-3 py-1 text-xs font-medium text-meet-accent hover:bg-meet-accent/10"
                >
                  Eli indir
                </button>
              </Row>
            ))}
          </Section>
        )}
        <Section title="Toplantıda" count={everyone.length}>
          {everyone.map((p) => (
            <Row key={p.id} p={p} isMe={p.id === me.id}>
              {p.state.screen && <MonitorUp size={18} className="text-meet-accent" title="Sunuyor" />}
              {p.state.hand && <Hand size={18} className="text-amber-500" />}
              {p.state.mic ? <Mic size={18} className="text-[#5f6368]" /> : <MicOff size={18} className="text-meet-red" />}
            </Row>
          ))}
        </Section>
      </div>
    </PanelShell>
  );
}

function Section({ title, count, children }) {
  return (
    <div className="mb-3 rounded-xl border border-[#dadce0]">
      <div className="flex items-center justify-between px-4 py-3 text-sm font-medium">
        <span>{title}</span>
        <span className="text-[#5f6368]">{count}</span>
      </div>
      <div className="pb-1">{children}</div>
    </div>
  );
}

function Row({ p, isMe, children }) {
  return (
    <div className="flex items-center gap-3 px-4 py-2 hover:bg-[#f1f3f4]">
      <Avatar name={p.name} seed={p.id} size={34} />
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm">
          {p.name} {isMe && <span className="text-[#5f6368]">(Siz)</span>}
        </div>
        {!p.connected && !isMe && <div className="text-xs text-[#5f6368]">Bağlanıyor…</div>}
      </div>
      <div className="flex items-center gap-2">{children}</div>
    </div>
  );
}

export function CopyLinkButton({ link, copied, onCopy }) {
  return (
    <div className="flex items-center gap-2 rounded-lg bg-[#f1f3f4] py-1 pl-3 pr-1 text-sm text-[#3c4043]">
      <span className="min-w-0 flex-1 truncate">{link}</span>
      <button type="button" onClick={onCopy} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full hover:bg-black/5" aria-label="Kopyala">
        {copied ? <Check size={18} className="text-[#188038]" /> : <Copy size={18} />}
      </button>
    </div>
  );
}

export function NotesPanel({ notes, onChange, onClose }) {
  return (
    <PanelShell title="Toplantı notları" onClose={onClose}>
      <div className="mx-4 rounded-lg bg-[#f1f3f4] px-4 py-3 text-xs leading-relaxed text-[#5f6368]">
        Notlar yalnızca sizde tutulur. Toplantı bitince özet ekranından sohbetle birlikte .md / .txt olarak indirebilirsiniz.
      </div>
      <textarea
        value={notes}
        onChange={(e) => onChange(e.target.value)}
        autoFocus
        placeholder={'• Alınan kararlar\n• Yapılacaklar\n• Sonraki adımlar'}
        className="thin-scroll m-4 flex-1 resize-none rounded-lg border border-[#dadce0] p-3 text-sm leading-relaxed text-[#202124] outline-none focus:border-meet-accent"
      />
      <div className="px-5 pb-4 text-right text-xs text-[#5f6368]">{notes.trim() ? `${notes.trim().split(/\s+/).length} kelime` : 'Boş'}</div>
    </PanelShell>
  );
}
