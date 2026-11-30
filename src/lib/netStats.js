// Canlı bağlantı kalitesi: RTCPeerConnection.getStats()
// Gecikme (RTT) seçili ICE aday çiftinden, paket kaybı gelen RTP akışlarından
// (son ölçümden bu yana fark) hesaplanır.

import { useEffect, useState } from 'react';

async function measure(pc, prev) {
  const state = pc.connectionState || pc.iceConnectionState;
  if (state === 'failed' || state === 'disconnected' || state === 'closed') {
    return { level: 0, state, rtt: null, loss: null };
  }
  const report = await pc.getStats();
  let rtt = null;
  let lost = 0;
  let received = 0;
  let selectedPairId = null;
  report.forEach((r) => {
    if (r.type === 'transport' && r.selectedCandidatePairId) selectedPairId = r.selectedCandidatePairId;
  });
  report.forEach((r) => {
    if (r.type === 'candidate-pair' && (r.id === selectedPairId || (!selectedPairId && (r.nominated || r.selected) && r.state === 'succeeded'))) {
      if (typeof r.currentRoundTripTime === 'number') rtt = r.currentRoundTripTime * 1000;
    }
    if (r.type === 'remote-inbound-rtp' && rtt == null && typeof r.roundTripTime === 'number') rtt = r.roundTripTime * 1000;
    if (r.type === 'inbound-rtp' && !r.isRemote) {
      lost += r.packetsLost || 0;
      received += r.packetsReceived || 0;
    }
  });
  const dLost = prev ? Math.max(0, lost - prev.lost) : 0;
  const dRecv = prev ? Math.max(0, received - prev.received) : received;
  const loss = dLost + dRecv > 0 ? (dLost / (dLost + dRecv)) * 100 : 0;

  let level = 3;
  if (rtt == null) level = state === 'connected' ? 3 : 2;
  else if (rtt > 400 || loss > 10) level = 1;
  else if (rtt > 180 || loss > 3) level = 2;
  return { level, state, rtt: rtt == null ? null : Math.round(rtt), loss: Math.round(loss * 10) / 10, lost, received };
}

/** { [peerId]: { level 0-3, rtt ms, loss %, state } } — her 2 sn'de güncellenir. */
export function useConnectionStats(clientRef, peerIds) {
  const [stats, setStats] = useState({});
  const key = peerIds.join(',');
  useEffect(() => {
    let prev = {};
    let alive = true;
    const run = async () => {
      const c = clientRef.current;
      if (!c) return;
      const next = {};
      await Promise.all(
        key
          .split(',')
          .filter(Boolean)
          .map(async (id) => {
            const pc = c.getPeerConnection(id);
            if (!pc) return;
            try {
              next[id] = await measure(pc, prev[id]);
            } catch {
              /* yoksay */
            }
          }),
      );
      prev = next;
      if (alive) setStats(next);
    };
    run();
    const t = setInterval(run, 2000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [clientRef, key]);
  return stats;
}
