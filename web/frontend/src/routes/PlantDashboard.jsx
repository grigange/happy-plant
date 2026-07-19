import { useState } from 'react';
import { useParams, useOutletContext } from 'react-router-dom';
import PlantScene from '../components/PlantScene';
import MoistureChart from '../components/MoistureChart';
import StatusPill from '../components/StatusPill';
import StatsRow from '../components/StatsRow';
import RangePills from '../components/RangePills';
import { useLatest } from '../hooks/useLatest';
import { useHistory } from '../hooks/useHistory';
import { moistureState } from '../util/moisture';

const RANGE_LABELS = {
  week: 'last 7 days',
  month: 'last 30 days',
  '3months': 'last 3 months',
  year: 'last year',
  all: 'all time',
};

const EMPTY_HISTORY = { t: [], moisture: [] };

// One plant's dashboard ("/plant/:id"): the living 3D hero + moisture history.
export default function PlantDashboard() {
  const { id } = useParams();
  const { plants, threshold } = useOutletContext();
  const [range, setRange] = useState('week');

  const { latest, status } = useLatest(id);
  const history = useHistory(id, range);
  const meta = plants.find((p) => p.id === id);

  const moisture = latest && typeof latest.moisture === 'number' ? latest.moisture : null;
  const state = moistureState(moisture, threshold);

  return (
    <>
      <section className="card hero">
        <div className="hero-head">
          <span className="plant-emoji">{meta?.emoji || '🌿'}</span>
          <div className="plant-names">
            <span className="plant-name">{meta?.name || id}</span>
            <span className="plant-location">{meta?.location || ''}</span>
          </div>
        </div>

        <PlantScene state={state} />

        <div className="readout">
          <div className="moisture">
            <span className="moisture-value">{moisture != null ? Math.round(moisture) : '--'}</span>
            <span className="moisture-unit">%</span>
          </div>
          <span className="moisture-label">soil moisture</span>
          <StatusPill status={status} />
        </div>

        <StatsRow temperature={latest?.temperature} humidity={latest?.humidity} />
      </section>

      <section className="card graph-card">
        <div className="graph-head">
          <h2 className="graph-title">Moisture</h2>
          <span className="graph-range">{RANGE_LABELS[range] || ''}</span>
        </div>
        <MoistureChart data={history || EMPTY_HISTORY} range={range} threshold={threshold} />
        <RangePills value={range} onChange={setRange} />
      </section>
    </>
  );
}
