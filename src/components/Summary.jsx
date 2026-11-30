import { useState } from 'react';
import { CheckCircle2, Clock3, Download, FileText, Home, MessageSquareText, RotateCcw, Star, Users } from 'lucide-react';
import { updateHistory } from '../lib/store';
import { cx, downloadFile, formatDate, formatDuration, formatTime } from '../lib/utils';
import { Btn } from './ui';

function buildMarkdown(s) {
  const lines = [
    `# Toplantı Özeti — ${s.title}`,
    '',
    `- **Oda kodu:** ${s.roomId}`,
    `- **Tarih:** ${formatDate(s.startedAt)} ${formatTime(s.startedAt)} – ${formatTime(s.endedAt)}`,
    `- **Süre:** ${formatDuration(s.durationSec)}`,
    `- **Katılımcılar:** ${[s.me, ...s.participants].join(', ')}`,
    '',
    '## Toplantı notları',
    '',
    s.notes.trim() || '_Not alınmadı._',
    '',
    '## Sohbet',
    '',
    ...(s.messages.length ? s.messages.map((m) => `- **[${formatTime(m.ts)}] ${m.mine ? s.me : m.name}:** ${m.text}`) : ['_Sohbette mesaj yok._']),
    '',
    '---',
    '_Geams ile oluşturuldu._',
  ];
  return lines.join('\n');
}

function buildText(s) {
  const hr = '='.repeat(48);
  return [
    `TOPLANTI ÖZETİ — ${s.title}`,
    hr,
    `Oda kodu    : ${s.roomId}`,
    `Tarih       : ${formatDate(s.startedAt)} ${formatTime(s.startedAt)} - ${formatTime(s.endedAt)}`,
    `Süre        : ${formatDuration(s.durationSec)}`,
    `Katılımcılar: ${[s.me, ...s.participants].join(', ')}`,
    '',
    'TOPLANTI NOTLARI',
    '-'.repeat(48),
    s.notes.trim() || '(Not alınmadı)',
    '',
    'SOHBET',
    '-'.repeat(48),
    ...(s.messages.length ? s.messages.map((m) => `[${formatTime(m.ts)}] ${m.mine ? s.me : m.name}: ${m.text}`) : ['(Sohbette mesaj yok)']),
    '',
  ].join('\n');
}

const RATING_TEXT = ['', 'Çok kötü', 'Kötü', 'İdare eder', 'İyi', 'Mükemmel'];

export default function Summary({ summary, onHome, onRejoin }) {
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const s = summary;
  const fileBase = `geams-${s.roomId}-${new Date(s.startedAt).toISOString().slice(0, 10)}`;

  const rate = (n) => {
    setRating(n);
    updateHistory(s.historyId, { rating: n });
  };

  return (
    <div className="thin-scroll flex h-full items-start justify-center overflow-y-auto px-4 py-10 sm:items-center">
      <div className="pop-in w-full max-w-2xl space-y-4">
        <div className="rounded-3xl border border-white/5 bg-meet-surface p-6 text-center shadow-2xl sm:p-8">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-meet-accent/15 text-meet-blue">
            <CheckCircle2 size={28} />
          </div>
          <h1 className="text-3xl font-normal text-white">Toplantı sona erdi</h1>
          <p className="mt-1 text-white/55">{s.title}</p>

          <div className="mt-6 grid grid-cols-3 gap-3">
            <Stat icon={Clock3} label="Süre" value={formatDuration(s.durationSec)} />
            <Stat icon={Users} label="Katılımcı" value={s.participants.length + 1} />
            <Stat icon={MessageSquareText} label="Mesaj" value={s.messages.length} />
          </div>

          {s.participants.length > 0 && (
            <p className="mt-4 text-sm text-white/50">
              {s.me} (siz), {s.participants.join(', ')}
            </p>
          )}

          <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
            <Btn className="py-2.5" onClick={() => downloadFile(`${fileBase}.md`, buildMarkdown(s), 'text/markdown')}>
              <Download size={16} /> Toplantı Özeti & Sohbeti İndir (.md)
            </Btn>
            <Btn variant="outline" className="py-2.5" onClick={() => downloadFile(`${fileBase}.txt`, buildText(s))}>
              <FileText size={16} /> .txt olarak indir
            </Btn>
          </div>
          {s.notes.trim() && <p className="mt-2 text-xs text-white/40">Aldığınız notlar ({s.notes.trim().split(/\s+/).length} kelime) dosyaya dahil.</p>}
        </div>

        <div className="rounded-3xl border border-white/5 bg-meet-surface p-6 text-center">
          <h2 className="text-white">Ses ve görüntü kalitesi nasıldı?</h2>
          <div className="mt-3 flex justify-center gap-1" onMouseLeave={() => setHover(0)}>
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                onMouseEnter={() => setHover(n)}
                onClick={() => rate(n)}
                aria-label={`${n} yıldız`}
                className="p-1 transition hover:scale-110"
              >
                <Star size={34} className={cx('transition', (hover || rating) >= n ? 'text-amber-400' : 'text-white/20')} fill={(hover || rating) >= n ? 'currentColor' : 'none'} />
              </button>
            ))}
          </div>
          <p className="mt-1 h-5 text-sm text-white/60">{rating ? `Teşekkürler! "${RATING_TEXT[rating]}" olarak kaydedildi.` : RATING_TEXT[hover]}</p>
        </div>

        <div className="flex flex-col-reverse justify-center gap-2 sm:flex-row">
          <Btn variant="outline" className="py-2.5" onClick={onRejoin}>
            <RotateCcw size={16} /> Tekrar katıl
          </Btn>
          <Btn className="py-2.5" onClick={onHome}>
            <Home size={16} /> Ana Menüye Dön
          </Btn>
        </div>
      </div>
    </div>
  );
}

function Stat({ icon: Icon, label, value }) {
  return (
    <div className="rounded-2xl bg-white/5 px-2 py-4">
      <Icon size={18} className="mx-auto text-meet-blue" />
      <div className="mt-2 font-mono text-lg text-white sm:text-xl">{value}</div>
      <div className="text-xs text-white/50">{label}</div>
    </div>
  );
}
