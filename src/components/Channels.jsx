import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { Hash, Plus, SendHorizontal, SmilePlus, Trash2 } from 'lucide-react';
import { channelsStore, useStore } from '../lib/store';
import { useAccount } from '../lib/auth';
import { cx, dayLabel, formatTime } from '../lib/utils';
import { Avatar } from './Media';
import { Btn, Modal, inputCls, toast } from './ui';

const REACTIONS = ['👍', '❤️', '🚀'];

function rid() {
  return Math.random().toString(36).slice(2, 12);
}

/** Basit linkleştirme (http/https) — toplantı davet linkleri tıklanabilir olsun. */
function Linkify({ text }) {
  const parts = text.split(/(https?:\/\/[^\s]+)/g);
  return parts.map((p, i) =>
    /^https?:\/\//.test(p) ? (
      <a key={i} href={p} className="text-meet-blue underline decoration-meet-blue/40 hover:decoration-meet-blue" target={p.startsWith(window.location.origin) ? undefined : '_blank'} rel="noreferrer">
        {p}
      </a>
    ) : (
      <Fragment key={i}>{p}</Fragment>
    ),
  );
}

export default function Channels() {
  const acc = useAccount();
  const data = useStore(channelsStore);
  const [activeId, setActiveId] = useState(data.channels[0]?.id || 'genel');
  const [text, setText] = useState('');
  const [creating, setCreating] = useState(false);
  const listRef = useRef(null);
  const isAdmin = acc?.role === 'admin';

  const channel = data.channels.find((c) => c.id === activeId) || data.channels[0];
  const messages = useMemo(() => data.messages[channel?.id] || [], [data.messages, channel?.id]);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length, channel?.id]);

  if (!channel) return null;

  const update = (fn) =>
    channelsStore.set((d) => ({ ...d, messages: { ...d.messages, [channel.id]: fn(d.messages[channel.id] || []) } }));

  const send = (e) => {
    e?.preventDefault();
    const t = text.trim();
    if (!t || !acc) return;
    update((list) => [...list, { id: rid(), authorId: acc.id, authorName: acc.fullName, text: t.slice(0, 4000), ts: Date.now(), reactions: {} }].slice(-500));
    setText('');
  };

  const react = (msgId, emoji) => {
    if (!acc) return;
    update((list) =>
      list.map((m) => {
        if (m.id !== msgId) return m;
        const users = new Set(m.reactions?.[emoji] || []);
        if (users.has(acc.id)) users.delete(acc.id);
        else users.add(acc.id);
        const reactions = { ...m.reactions, [emoji]: [...users] };
        if (!users.size) delete reactions[emoji];
        return { ...m, reactions };
      }),
    );
  };

  const removeMsg = (msgId) => update((list) => list.filter((m) => m.id !== msgId));

  const deleteChannel = () => {
    if (!confirm(`#${channel.name} kanalı ve tüm mesajları silinsin mi?`)) return;
    channelsStore.set((d) => {
      const messages = { ...d.messages };
      delete messages[channel.id];
      return { channels: d.channels.filter((c) => c.id !== channel.id), messages };
    });
    setActiveId('genel');
  };

  return (
    <div className="flex h-full min-h-0 flex-col md:flex-row">
      {/* Kanal listesi */}
      <aside className="shrink-0 border-b border-white/5 bg-[#16181a] md:w-64 md:border-b-0 md:border-r">
        <div className="flex items-center justify-between px-4 pb-2 pt-4">
          <h2 className="text-sm font-medium text-white/80">Kanallar</h2>
          {isAdmin && (
            <button type="button" onClick={() => setCreating(true)} className="flex h-8 w-8 items-center justify-center rounded-lg text-white/60 hover:bg-white/10 hover:text-white" title="Yeni kanal oluştur (Admin)" aria-label="Yeni kanal oluştur">
              <Plus size={18} />
            </button>
          )}
        </div>
        <nav className="thin-scroll flex gap-1 overflow-x-auto px-2 pb-3 md:flex-col md:overflow-visible">
          {data.channels.map((c) => {
            const count = (data.messages[c.id] || []).length;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setActiveId(c.id)}
                className={cx(
                  'flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition',
                  c.id === channel.id ? 'bg-meet-accent/20 text-white' : 'text-white/60 hover:bg-white/5 hover:text-white',
                )}
              >
                <Hash size={16} className={c.id === channel.id ? 'text-meet-blue' : ''} />
                <span className="flex-1 truncate">{c.name}</span>
                <span className="hidden text-[11px] text-white/35 md:inline">{count}</span>
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Mesajlar */}
      <section className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-3 border-b border-white/5 px-5 py-3">
          <Hash size={20} className="text-meet-blue" />
          <div className="min-w-0 flex-1">
            <h1 className="truncate font-medium text-white">{channel.name}</h1>
            {channel.desc && <p className="truncate text-xs text-white/50">{channel.desc}</p>}
          </div>
          {isAdmin && channel.id !== 'genel' && (
            <Btn variant="ghost" className="px-2 text-xs hover:text-rose-300" onClick={deleteChannel} title="Kanalı sil">
              <Trash2 size={15} />
            </Btn>
          )}
        </header>

        <div ref={listRef} className="thin-scroll min-h-0 flex-1 overflow-y-auto px-2 py-3 sm:px-4">
          {messages.length === 0 && <p className="py-16 text-center text-sm text-white/40">Bu kanalda henüz mesaj yok. İlk mesajı siz yazın!</p>}
          {messages.map((m, i) => {
            const prev = messages[i - 1];
            const newDay = !prev || dayLabel(prev.ts) !== dayLabel(m.ts);
            const grouped = !newDay && prev && prev.authorId === m.authorId && m.ts - prev.ts < 5 * 60000;
            const canDelete = acc && (m.authorId === acc.id || isAdmin);
            const reactions = Object.entries(m.reactions || {}).filter(([, u]) => u.length);
            return (
              <Fragment key={m.id}>
                {newDay && (
                  <div className="my-3 flex items-center gap-3 px-2 text-[11px] font-medium uppercase tracking-wide text-white/35">
                    <span className="h-px flex-1 bg-white/10" /> {dayLabel(m.ts)} <span className="h-px flex-1 bg-white/10" />
                  </div>
                )}
                <div className={cx('group relative flex gap-3 rounded-lg px-2 hover:bg-white/[0.03]', grouped ? 'py-0.5' : 'mt-2 py-1.5')}>
                  <div className="w-9 shrink-0">{!grouped && <Avatar name={m.authorName} seed={m.authorId} size={36} />}</div>
                  <div className="min-w-0 flex-1">
                    {!grouped && (
                      <div className="flex items-baseline gap-2">
                        <span className={cx('text-sm font-medium', m.authorId === 'bot' ? 'text-meet-blue' : 'text-white')}>{m.authorName}</span>
                        <span className="text-[11px] text-white/35">{formatTime(m.ts)}</span>
                      </div>
                    )}
                    <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-white/85">
                      <Linkify text={m.text} />
                    </p>
                    {reactions.length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {reactions.map(([emoji, users]) => (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => react(m.id, emoji)}
                            className={cx(
                              'flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs transition',
                              users.includes(acc?.id) ? 'border-meet-accent bg-meet-accent/20 text-white' : 'border-white/10 bg-white/5 text-white/70 hover:border-white/25',
                            )}
                          >
                            {emoji} <span className="font-medium">{users.length}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  {/* Hover tepkileri */}
                  <div className="absolute -top-3 right-3 hidden items-center gap-0.5 rounded-lg border border-white/10 bg-meet-surface p-0.5 shadow-lg group-hover:flex group-focus-within:flex">
                    <SmilePlus size={14} className="mx-1 text-white/40" />
                    {REACTIONS.map((e) => (
                      <button key={e} type="button" onClick={() => react(m.id, e)} className="flex h-7 w-7 items-center justify-center rounded-md text-base hover:bg-white/10" aria-label={`${e} tepkisi`}>
                        {e}
                      </button>
                    ))}
                    {canDelete && m.authorId !== 'bot' && (
                      <button type="button" onClick={() => removeMsg(m.id)} className="flex h-7 w-7 items-center justify-center rounded-md text-white/50 hover:bg-white/10 hover:text-rose-300" aria-label="Mesajı sil">
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>
              </Fragment>
            );
          })}
        </div>

        <form onSubmit={send} className="border-t border-white/5 p-3 sm:p-4">
          <div className="flex items-end gap-2 rounded-xl border border-meet-border bg-meet-surface px-3 py-2 focus-within:border-meet-blue">
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  send();
                }
              }}
              rows={1}
              placeholder={`#${channel.name} kanalına mesaj yazın`}
              className="max-h-40 min-h-[24px] flex-1 resize-none bg-transparent py-1 text-sm text-white outline-none placeholder:text-white/35"
              aria-label="Mesaj"
            />
            <button type="submit" disabled={!text.trim()} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-meet-accent text-white transition hover:brightness-110 disabled:bg-transparent disabled:text-white/30" aria-label="Gönder">
              <SendHorizontal size={17} />
            </button>
          </div>
          <p className="mt-1.5 px-1 text-[11px] text-white/35">Enter gönderir · Shift+Enter yeni satır · Mesajlar bu tarayıcıda saklanır ve açık sekmeler arasında anlık senkronize olur.</p>
        </form>
      </section>

      {creating && (
        <CreateChannelModal
          onClose={() => setCreating(false)}
          onCreated={(id) => {
            setActiveId(id);
            setCreating(false);
          }}
        />
      )}
    </div>
  );
}

function CreateChannelModal({ onClose, onCreated }) {
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [err, setErr] = useState(null);
  const slug = name
    .toLocaleLowerCase('tr')
    .replace(/[çğıöşü]/g, (c) => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u' })[c])
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 30);

  const create = () => {
    if (slug.length < 2) return setErr('Kanal adı en az 2 karakter olmalı.');
    if (channelsStore.get().channels.some((c) => c.id === slug)) return setErr('Bu isimde bir kanal zaten var.');
    channelsStore.set((d) => ({
      channels: [...d.channels, { id: slug, name: slug, desc: desc.trim().slice(0, 120), createdAt: Date.now() }],
      messages: { ...d.messages, [slug]: [] },
    }));
    toast(`#${slug} kanalı oluşturuldu`, 'success');
    onCreated(slug);
  };

  return (
    <Modal
      title="Yeni kanal oluştur"
      onClose={onClose}
      footer={
        <>
          <Btn variant="ghost" onClick={onClose}>Vazgeç</Btn>
          <Btn onClick={create} disabled={slug.length < 2}>Oluştur</Btn>
        </>
      }
    >
      <div className="space-y-4">
        <label className="block">
          <span className="mb-1 block text-xs text-white/50">Kanal adı</span>
          <div className="relative">
            <Hash size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-white/40" />
            <input autoFocus value={name} onChange={(e) => (setName(e.target.value), setErr(null))} onKeyDown={(e) => e.key === 'Enter' && create()} placeholder="tasarim-ekibi" className={cx(inputCls, 'pl-9')} />
          </div>
          {name && slug !== name && <span className="mt-1 block text-xs text-white/40">Kanal adı: #{slug || '…'}</span>}
        </label>
        <label className="block">
          <span className="mb-1 block text-xs text-white/50">Açıklama (isteğe bağlı)</span>
          <input value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Bu kanal ne için?" className={inputCls} />
        </label>
        {err && <p className="text-sm text-rose-300">{err}</p>}
      </div>
    </Modal>
  );
}
