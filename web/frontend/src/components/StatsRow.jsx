// Secondary stats: temperature (°C) + humidity (%rh). Nulls show as placeholders.
export default function StatsRow({ temperature, humidity }) {
  return (
    <div className="secondary">
      <div className="stat">
        <span className="stat-icon">🌡</span>
        <span>{temperature != null ? `${Math.round(temperature)}°` : '--°'}</span>
      </div>
      <div className="stat">
        <span className="stat-icon">💧</span>
        <span>{humidity != null ? `${Math.round(humidity)} %rh` : '-- %rh'}</span>
      </div>
    </div>
  );
}
