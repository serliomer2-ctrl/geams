import { useState } from 'react';
import Lobby from './components/Lobby';
import Room from './components/Room';
import { readRoomFromUrl, setRoomInUrl } from './lib/utils';
import { sanitizeRoomId } from './lib/room';

export default function App() {
  const [phase, setPhase] = useState('lobby'); // 'lobby' | 'room' | 'left'
  const [config, setConfig] = useState(null);
  const [lastRoom, setLastRoom] = useState(() => sanitizeRoomId(readRoomFromUrl()));

  if (phase === 'room' && config) {
    return (
      <Room
        key={config.roomId + config.joinedAt}
        config={config}
        onLeave={() => {
          setLastRoom(config.roomId);
          setConfig(null);
          setPhase('left');
        }}
      />
    );
  }

  if (phase === 'left') {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-6 px-6 text-center">
        <h1 className="text-3xl font-normal text-white">Görüşmeden ayrıldınız</h1>
        <p className="text-white/60">Toplantı diğer katılımcılar için devam ediyor.</p>
        <div className="flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => {
              setRoomInUrl(lastRoom);
              setPhase('lobby');
            }}
            className="rounded-full border border-meet-border px-6 py-2.5 font-medium text-meet-blue hover:bg-white/5"
          >
            Yeniden katıl
          </button>
          <button
            type="button"
            onClick={() => {
              setRoomInUrl('');
              setLastRoom('');
              setPhase('lobby');
            }}
            className="rounded-full bg-meet-accent px-6 py-2.5 font-medium text-white hover:bg-[#1765cc]"
          >
            Ana ekrana dön
          </button>
        </div>
      </div>
    );
  }

  return (
    <Lobby
      initialRoom={lastRoom}
      onJoin={(cfg) => {
        setConfig({ ...cfg, joinedAt: Date.now() });
        setPhase('room');
      }}
    />
  );
}
