import { useOutletContext } from 'react-router-dom';
import { MEDIUM_BAND } from '../util/moisture';

// Light, read-only settings view ("/settings"). Real config lives on the server
// (env vars + plants.json); this surfaces the effective values.
export default function Settings() {
  const { plants, threshold } = useOutletContext();

  return (
    <section className="card">
      <h2 className="graph-title">Settings</h2>
      <p className="muted">
        Configuration is managed on the server (environment variables + plants.json).
        This page shows the values currently in effect.
      </p>

      <dl className="settings-list">
        <div><dt>Moisture threshold</dt><dd>{threshold}%</dd></div>
        <div><dt>Medium band</dt><dd>{threshold}%–{threshold + MEDIUM_BAND}%</dd></div>
        <div><dt>Healthy at</dt><dd>≥ {threshold + MEDIUM_BAND}%</dd></div>
        <div><dt>Plants</dt><dd>{plants.length}</dd></div>
      </dl>

      <ul className="settings-plants">
        {plants.map((p) => (
          <li key={p.id}>
            <span>{p.emoji || '🌱'} {p.name}</span>
            <span className="muted">{p.location}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
