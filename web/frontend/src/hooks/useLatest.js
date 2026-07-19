import { useEffect, useState } from 'react';
import { getLatest } from '../api';

const POLL_MS = 10000;

// Polls the latest reading for one plant every 10s; cleans up on id change /
// unmount. Keeps the last good value if a poll fails.
export function useLatest(id) {
  const [latest, setLatest] = useState(null);
  const [status, setStatus] = useState('unknown');

  useEffect(() => {
    if (!id) return undefined;
    let alive = true;

    const tick = async () => {
      try {
        const data = await getLatest(id);
        if (!alive) return;
        setLatest(data.latest);
        setStatus(data.status);
      } catch {
        /* keep last value */
      }
    };

    tick();
    const timer = setInterval(tick, POLL_MS);
    return () => { alive = false; clearInterval(timer); };
  }, [id]);

  return { latest, status };
}
