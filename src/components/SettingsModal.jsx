import { useState } from 'react';
import { Bell, BellOff, Check, MonitorPlay, Palette, Play, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import { AccountSecurity } from './Account';
import { localMedia, useLocalMedia } from '../lib/localMedia';
import { ACCENTS, settingsStore, updateSettings, useStore } from '../lib/store';
import { QUALITY, getAudioContext, playChime } from '../lib/media';
import { cx } from '../lib/utils';
import { Btn, Modal, Toggle } from './ui';
import { BackgroundPicker } from './GreenRoom';

function Section({ icon: Icon, title, desc, children }) {
  return (
    <section className="border-b border-white/5 py-5 first:pt-0 last:border-0 last:pb-0">
      <div className="mb-3 flex items-start gap-3">
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-meet-accent/15 text-meet-blue">
          <Icon size={17} />
        </span>
        <div>
          <h3 className="text-sm font-medium text-white">{title}</h3>
          {desc && <p className="text-xs text-white/50">{desc}</p>}
        </div>
      </div>
      <div className="pl-11">{children}</div>
    </section>
  );
}

export default function SettingsModal({ onClose, showBackground = false, initialTab = 'general' }) {
  const s = useStore(settingsStore);
  const lm = useLocalMedia();
  const res = lm.camTrack?.getSettings?.();
  const [tab, setTab] = useState(initialTab);

  return (
    <Modal title="Ayarlar" onClose={onClose} footer={<Btn onClick={onClose}>Tamam</Btn>}>
      <div className="mb-5 flex gap-1 rounded-xl bg-black/25 p-1" role="tablist">
        {[
          ['general', 'Genel', SlidersHorizontal],
          ['account', 'Hesap & Güvenlik', ShieldCheck],
        ].map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={cx('flex flex-1 items-center justify-center gap-2 rounded-lg py-2 text-sm transition', tab === id ? 'bg-white/10 text-white' : 'text-white/55 hover:text-white')}
          >
            <Icon size={15} /> {label}
          </button>
        ))}
      </div>
      {tab === 'account' ? (
        <AccountSecurity />
      ) : (
      <>
      <Section icon={MonitorPlay} title="Video kalitesi" desc="Kameradan istenen çözünürlük (getUserMedia kısıtlaması). Toplantı sırasında da anında uygulanır.">
        <div className="grid gap-2 sm:grid-cols-2">
          {Object.entries(QUALITY).map(([k, q]) => (
            <button
              key={k}
              type="button"
              onClick={() => localMedia.setQuality(k)}
              className={cx(
                'flex items-center justify-between rounded-xl border px-4 py-3 text-left text-sm transition',
                s.quality === k ? 'border-meet-accent bg-meet-accent/10 text-white' : 'border-meet-border text-white/80 hover:bg-white/5',
              )}
            >
              <span>
                <span className="block font-medium">{k === '720' ? '720p HD' : '360p Veri Tasarrufu'}</span>
                <span className="text-xs text-white/50">{q.width}×{q.height}</span>
              </span>
              {s.quality === k && <Check size={18} className="text-meet-blue" />}
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-white/40">
          Şu anki kamera akışı: {res?.width ? <span className="font-mono text-white/70">{res.width}×{res.height}</span> : 'kamera kapalı'}
        </p>
      </Section>

      {showBackground && (
        <Section icon={Palette} title="Arka plan efekti" desc="İşlenmiş görüntü diğer katılımcılara da gönderilir.">
          <BackgroundPicker value={lm.background} onChange={(v) => localMedia.setBackground(v)} engine={lm.engine} />
        </Section>
      )}

      <Section icon={s.sounds ? Bell : BellOff} title="Bildirim sesleri" desc="Katılım, ayrılma, el kaldırma ve yeni mesaj sesleri.">
        <div className="flex items-center gap-3">
          <Toggle checked={s.sounds} onChange={(v) => updateSettings({ sounds: v })} label="Bildirim sesleri" />
          <span className="text-sm text-white/80">{s.sounds ? 'Açık' : 'Kapalı'}</span>
          <Btn
            variant="ghost"
            className="ml-auto"
            disabled={!s.sounds}
            onClick={() => {
              getAudioContext();
              playChime('join');
              setTimeout(() => playChime('message'), 450);
            }}
          >
            <Play size={14} /> Dinle
          </Btn>
        </div>
      </Section>

      <Section icon={Palette} title="Tema vurgu rengi" desc="Butonlar ve aktif öğeler anında değişir.">
        <div className="flex flex-wrap gap-3">
          {Object.entries(ACCENTS).map(([k, a]) => (
            <button
              key={k}
              type="button"
              onClick={() => updateSettings({ accent: k })}
              className={cx('flex items-center gap-2 rounded-full border py-1.5 pl-1.5 pr-4 text-sm transition', s.accent === k ? 'border-white/70 bg-white/5' : 'border-meet-border hover:bg-white/5')}
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full" style={{ background: a.solid }}>
                {s.accent === k && <Check size={15} className="text-white" />}
              </span>
              <span className="text-white/90">{a.label}</span>
              <span className="font-mono text-xs text-white/40">{a.solid}</span>
            </button>
          ))}
        </div>
      </Section>
      </>
      )}
    </Modal>
  );
}
