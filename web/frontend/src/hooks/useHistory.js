import { useEffect, useState } from 'react';
import { getHistory } from '../api';

// Loads downsampled history for a plant + range; refetches when either changes.
export function useHistory(id, range) {
  const [data, setData] = useState(null);

  useEffect(() => {
    if (!id) return undefined;
    let alive = true;
    getHistory(id, range)
      .then((d) => { if (alive) setData(d); })
      .catch(() => {});
    return () => { alive = false; };
  }, [id, range]);

  return data;
}
