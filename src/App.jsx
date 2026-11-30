import { useEffect, useState } from 'react';
import Dashboard from './components/Dashboard';
import Room from './components/Room';
import Summary from './components/Summary';
import { Toaster } from './components/ui';
import { applyAccent, settingsStore, useStore } from './lib/store';
import { localMedia } from './lib/localMedia';
import { sanitizeRoomId } from './lib/room';
import { readModeFromUrl, readRoomFromUrl, setRoomInUrl } from './lib/utils';

// Akış:  1) Ana Menü (Dashboard + Green Room)  →  2) Toplantı  →  3) Özet
export default function App() {
  const settings = useStore(settingsStore);
  const [phase, setPhase] = useState('dashboard'); // 'dashboard' | 'room' | 'summary'
  const [config, setConfig] = useState(null);
  const [summary, setSummary] = useState(null);
  const [invite, setInvite] = useState(() => {
    const roomId = sanitizeRoomId(readRoomFromUrl());
    return roomId ? { roomId, audioOnly: readModeFromUrl() } : null;
  });

  useEffect(() => applyAccent(settings.accent), [settings.accent]);

  // Kamera/mikrofon uygulama açılır açılmaz Green Room için başlatılır.
  useEffect(() => {
    localMedia.init();
  }, []);

  const join = ({ roomId, title, audioOnly }) => {
    setConfig({ roomId, title: title || 'Toplantı', audioOnly: !!audioOnly, name: settings.name.trim(), joinedAt: Date.now() });
    setPhase('room');
  };

  let content;
  if (phase === 'room' && config) {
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
