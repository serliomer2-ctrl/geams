import { useEffect, useState } from 'react';
import Dashboard from './components/Dashboard';
import Room from './components/Room';
import Summary from './components/Summary';
import AuthScreen from './components/AuthScreen';
import { ensureDefaultAdmin, useAccount } from './lib/auth';
import { Toaster } from './components/ui';
import { applyAccent, settingsStore, useStore } from './lib/store';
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
      <Toaster />
    </>
  );
}
