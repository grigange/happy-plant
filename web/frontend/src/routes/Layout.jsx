import { Suspense } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { usePlants } from '../hooks/usePlants';
import PlantPicker from '../components/PlantPicker';

// App shell: shared topbar (brand + picker + settings) and the routed outlet.
// Loads the plant roster once and shares it with routes via Outlet context.
export default function Layout() {
  const { plants, threshold, loading, error } = usePlants();
  const match = useLocation().pathname.match(/^\/plant\/([^/]+)/);
  const currentId = match ? decodeURIComponent(match[1]) : null;

  return (
    <main className="app">
      <header className="topbar">
        <Link className="brand" to="/">
          <span className="brand-emoji">🌿</span>
          <span className="brand-name">Happy Plant</span>
        </Link>
        <div className="topbar-actions">
          <PlantPicker plants={plants} currentId={currentId} />
          <Link className="icon-btn" to="/settings" aria-label="Settings">⚙</Link>
        </div>
      </header>

      <Suspense fallback={<section className="card"><p className="muted">Loading…</p></section>}>
        <Outlet context={{ plants, threshold, loading, error }} />
      </Suspense>

      <footer className="foot">🌿 Happy Plant</footer>
    </main>
  );
}
