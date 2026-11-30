import { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  CalendarPlus,
  CircleDot,
  Hand,
  History,
  Home,
  KeyRound,
  Link2,
  LogOut,
  MessageSquareText,
  MessagesSquare,
  Mic,
  MonitorPlay,
  MonitorUp,
  NotebookPen,
  Palette,
  PhoneOff,
  Presentation,
  Settings,
  Shield,
  Users,
  Video,
  Volume2,
} from 'lucide-react';
import CommandPalette, { sendCommand } from './components/CommandPalette';
import { toast } from './components/ui';
import Dashboard from './components/Dashboard';
import Room from './components/Room';
import Summary from './components/Summary';
import AuthScreen from './components/AuthScreen';
import { ensureDefaultAdmin, logout, useAccount } from './lib/auth';
import { Toaster } from './components/ui';
import { ACCENTS, applyAccent, settingsStore, updateSettings, useStore } from './lib/store';
import { localMedia } from './lib/localMedia';
import { sanitizeRoomId } from './lib/room';
import { readModeFromUrl, readRoomFromUrl, setRoomInUrl } from './lib/utils';

// Akış:  0) Giriş / Kayıt  →  1) Ana Menü (Dashboard + Green Room)  →  2) Toplantı  →  3) Özet
export default function App() {
  const settings = useStore(settingsStore);
  const account = useAccount();
  const [authReady, setAuthReady] = useState(false);
  const [phase, setPhase] = useState('dashboard'); // 'dashboard' | 'room' | 'summary'
  const [config, setConfig] = useState(null);
  const [summary, setSummary] = useState(null);
  const [invite, setInvite] = useState(() => {
    const roomId = sanitizeRoomId(readRoomFromUrl());
    return roomId ? { roomId, audioOnly: readModeFromUrl() } : null;
  });

  useEffect(() => applyAccent(settings.accent), [settings.accent]);

  // İlk açılışta kullanıcı listesi boşsa admin/admin hesabını oluştur.
  useEffect(() => {
    ensureDefaultAdmin().finally(() => setAuthReady(true));
  }, []);

  // Kamera/mikrofon yalnızca oturum açıkken (Green Room için) çalışır.
  const signedIn = !!account;
  useEffect(() => {
    if (signedIn) {
      localMedia.init();
    } else {
      localMedia.shutdown();
      setPhase('dashboard');
      setConfig(null);
    }
  }, [signedIn]);

  const join = ({ roomId, title, audioOnly }) => {
    setConfig({ roomId, title: title || 'Toplantı', audioOnly: !!audioOnly, name: settings.name.trim(), joinedAt: Date.now() });
    setPhase('room');
  };

  // ── Komut paleti (Ctrl+K) ──
  const commands = useMemo(() => {
    const list = [];
    const add = (group, id, title, icon, run, keywords, hint) => list.push({ group, id, title, icon, run, keywords, hint });
    if (phase === 'room') {
      add('Toplantı', 'mic', 'Mikrofonu aç / kapat', Mic, () => sendCommand('mic'), 'ses sessiz mute', 'Ctrl+D');
      add('Toplantı', 'cam', 'Kamerayı aç / kapat', Video, () => sendCommand('cam'), 'video', 'Ctrl+E');
      add('Toplantı', 'share', 'Ekran paylaş / durdur', MonitorUp, () => sendCommand('share'), 'sunum present');
      add('Toplantı', 'wb', 'Beyaz tahtayı aç / kapat', Presentation, () => sendCommand('whiteboard'), 'whiteboard çizim');
      add('Toplantı', 'rec', 'Kaydı başlat / durdur (REC)', CircleDot, () => sendCommand('record'), 'kayıt record video');
      add('Toplantı', 'hand', 'El kaldır / indir', Hand, () => sendCommand('hand'), 'soru');
      add('Toplantı', 'chat', 'Sohbeti aç', MessageSquareText, () => sendCommand('chat'), 'mesaj dosya');
      add('Toplantı', 'people', 'Katılımcıları göster', Users, () => sendCommand('people'), 'kişiler');
      add('Toplantı', 'notes', 'Toplantı notları', NotebookPen, () => sendCommand('notes'), 'not');
      add('Toplantı', 'copy', 'Davet linkini kopyala', Link2, () => sendCommand('copyLink'), 'paylaş link');
      add('Toplantı', 'leave', 'Toplantıdan ayrıl', PhoneOff, () => sendCommand('leave'), 'çık bitir');
    } else {
      const go = (view) => () => {
        setPhase('dashboard');
        setTimeout(() => sendCommand('nav', { view }), 0);
      };
      const act = (name) => () => {
        setPhase('dashboard');
        setTimeout(() => sendCommand(name), 0);
      };
      add('Toplantı', 'instant', 'Anında Toplantı Başlat', Video, act('instant'), 'yeni meeting başla');
      add('Toplantı', 'audio', 'Sesli Oda Başlat (Podcast modu)', Mic, act('audio'), 'discord ses');
      add('Toplantı', 'later', 'Daha sonra için link oluştur', Link2, act('later'), 'davet');
      add('Toplantı', 'schedule', 'Toplantı planla', CalendarPlus, act('schedule'), 'takvime ekle');
      add('Git', 'home', 'Ana Sayfaya Git', Home, go('home'), 'dashboard green room');
      add('Git', 'channels', 'Kanallara Git', MessagesSquare, go('channels'), 'genel projeler rastgele sohbet');
      add('Git', 'calendar', 'Takvime Git', CalendarDays, go('calendar'), 'planlanmış');
      add('Git', 'history', 'Geçmiş Görüşmelere Git', History, go('history'), 'gecmis');
      add('Git', 'people', 'Kişilere Git', Users, go('people'), 'ekip');
      if (account?.role === 'admin') add('Git', 'admin', 'Yönetim Panelini Aç', Shield, go('admin'), 'admin kullanıcı');
      add('Hesap', 'settings', 'Ayarları Aç', Settings, act('settings'), 'tercihler');
      if (!account?.guest) add('Hesap', 'password', 'Şifre Değiştir', KeyRound, act('account'), 'güvenlik hesap');
    }
    const keys = Object.keys(ACCENTS);
    add('Görünüm', 'theme-next', 'Temayı Değiştir (sıradaki renk)', Palette, () => {
      const next = keys[(keys.indexOf(settingsStore.get().accent) + 1) % keys.length];
      updateSettings({ accent: next });
      toast(`Tema: ${ACCENTS[next].label}`, 'success');
    }, 'renk tema accent');
    keys.forEach((k) => add('Görünüm', `theme-${k}`, `Tema: ${ACCENTS[k].label}`, Palette, () => updateSettings({ accent: k }), 'renk tema'));
    add('Görünüm', 'q720', 'Video kalitesi: 720p HD', MonitorPlay, () => localMedia.setQuality('720').then(() => toast('Video kalitesi 720p', 'success')), 'çözünürlük');
    add('Görünüm', 'q360', 'Video kalitesi: 360p Veri Tasarrufu', MonitorPlay, () => localMedia.setQuality('360').then(() => toast('Video kalitesi 360p', 'success')), 'çözünürlük');
    add('Görünüm', 'sounds', `Bildirim seslerini ${settings.sounds ? 'kapat' : 'aç'}`, Volume2, () => updateSettings({ sounds: !settingsStore.get().sounds }), 'ses bip');
    if (phase !== 'room') add('Hesap', 'logout', 'Çıkış Yap', LogOut, logout, 'logout oturum');
    return list;
  }, [phase, account, settings.sounds]);

  let content;
  if (!authReady) {
    content = null;
  } else if (!account) {
    content = <AuthScreen invite={invite} />;
  } else if (phase === 'room' && config) {
    content = (
      <Room
        key={config.roomId + config.joinedAt}
        config={config}
        onLeave={(s) => {
          setSummary(s);
          setRoomInUrl('');
          setInvite(null);
          setPhase('summary');
        }}
      />
    );
  } else if (phase === 'summary' && summary) {
    content = (
      <Summary
        summary={summary}
        onHome={() => setPhase('dashboard')}
        onRejoin={() => join({ roomId: summary.roomId, title: summary.title, audioOnly: summary.audioOnly })}
      />
    );
  } else {
    content = <Dashboard onJoin={join} invite={invite} />;
  }

  return (
    <>
      {content}
      <CommandPalette commands={commands} enabled={!!account} />
      <Toaster />
    </>
  );
}
