import { useEffect, useState } from 'react';
import { getHistory, POLL_MS } from '../api';

// Loads downsampled history for a plant + range, then keeps polling so the graph
// tracks live readings the same way the hero readout does. The server buckets
// every range down to a few hundred points, so a refetch stays cheap even for
// "all" — no need to diff or append client-side.
export function useHistory(id, range) {
  const [data, setData] = useState(null);

  useEffect(() => {
    if (!id) return undefined;
    let alive = true;

    const tick = async () => {
      try {
        const d = await getHistory(id, range);
        if (alive) setData(d);
      } catch {
        /* keep the last good payload — a failed poll shouldn't blank the chart */
      }
    };

    tick();
    const timer = setInterval(tick, POLL_MS);
    return () => { alive = false; clearInterval(timer); };
  }, [id, range]);

  return data;
}
