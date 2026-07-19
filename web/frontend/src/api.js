// Thin wrappers over the Flask JSON API. In dev, Vite proxies /api → :8080.
async function getJSON(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} → ${res.status}`);
  return res.json();
}

export const getPlants = () => getJSON('/api/plants');
export const getLatest = (id) =>
  getJSON(`/api/plants/${encodeURIComponent(id)}/latest`);
export const getHistory = (id, range) =>
  getJSON(`/api/plants/${encodeURIComponent(id)}/history?range=${encodeURIComponent(range)}`);
