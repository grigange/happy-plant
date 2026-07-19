// Thin wrappers over the Flask JSON API. In dev, Vite proxies /api → :8080.
async function getJSON(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} → ${res.status}`);
  return res.json();
}

// Shared live-poll cadence. The hero readout and the history graph render the
// same underlying stream, so they refresh together — a chart that lags the big
// number above it reads as broken.
export const POLL_MS = 10000;

export const getPlants = () => getJSON('/api/plants');
export const getLatest = (id) =>
  getJSON(`/api/plants/${encodeURIComponent(id)}/latest`);
export const getHistory = (id, range) =>
  getJSON(`/api/plants/${encodeURIComponent(id)}/history?range=${encodeURIComponent(range)}`);
