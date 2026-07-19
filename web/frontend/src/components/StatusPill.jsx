const STATUS_TEXT = {
  healthy: 'Healthy',
  needs_water: 'Needs water',
  unknown: 'Waiting for data…',
};

export default function StatusPill({ status }) {
  const s = status || 'unknown';
  return (
    <span className="status-pill" data-status={s}>
      {STATUS_TEXT[s] || STATUS_TEXT.unknown}
    </span>
  );
}
