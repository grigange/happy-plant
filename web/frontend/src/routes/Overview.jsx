import { Link, useOutletContext } from 'react-router-dom';
import StatusPill from '../components/StatusPill';

// All-plants overview ("/"). A grid of cards linking to each plant dashboard.
export default function Overview() {
  const { plants, loading, error } = useOutletContext();

  if (loading) return <section className="card"><p className="muted">Loading…</p></section>;
  if (error) return <section className="card"><p className="muted">Could not load plants.</p></section>;
  if (!plants.length) return <section className="card"><p className="muted">No plants yet.</p></section>;

  return (
    <section className="overview-grid">
      {plants.map((p) => {
        const m = p.latest && typeof p.latest.moisture === 'number' ? Math.round(p.latest.moisture) : null;
        return (
          <Link key={p.id} to={`/plant/${encodeURIComponent(p.id)}`} className="card plant-card">
            <span className="plant-card-emoji">{p.emoji || '🌱'}</span>
            <div className="plant-card-body">
              <span className="plant-card-name">{p.name}</span>
              <span className="plant-card-loc">{p.location}</span>
            </div>
            <div className="plant-card-foot">
              <span className="plant-card-moist">{m != null ? `${m}%` : '--'}</span>
              <StatusPill status={p.status} />
            </div>
          </Link>
        );
      })}
    </section>
  );
}
