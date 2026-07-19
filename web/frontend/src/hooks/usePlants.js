import { useEffect, useState } from 'react';
import { getPlants } from '../api';

// Loads the plant roster + threshold once. Owned by the layout, shared with
// routes via <Outlet context>.
export function usePlants() {
  const [plants, setPlants] = useState([]);
  const [threshold, setThreshold] = useState(30);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let alive = true;
    getPlants()
      .then((data) => {
        if (!alive) return;
        setPlants(data.plants || []);
        setThreshold(data.threshold ?? 30);
      })
      .catch((e) => { if (alive) setError(e); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);

  return { plants, threshold, loading, error };
}
