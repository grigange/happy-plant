import { useNavigate } from 'react-router-dom';

// Quick-nav dropdown in the topbar. Selecting a plant routes to /plant/:id.
export default function PlantPicker({ plants, currentId }) {
  const navigate = useNavigate();
  return (
    <div className="picker">
      <select
        aria-label="Choose a plant"
        value={currentId || ''}
        onChange={(e) => navigate(`/plant/${encodeURIComponent(e.target.value)}`)}
      >
        {!currentId && <option value="" disabled hidden>Choose a plant…</option>}
        {plants.map((p) => (
          <option key={p.id} value={p.id}>{`${p.emoji || '🌱'}  ${p.name}`}</option>
        ))}
      </select>
      <span className="picker-chevron" aria-hidden="true">▾</span>
    </div>
  );
}
