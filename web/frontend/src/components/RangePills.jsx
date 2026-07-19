const RANGES = [
  { key: 'week', label: 'Week' },
  { key: 'month', label: 'Month' },
  { key: '3months', label: '3M' },
  { key: 'year', label: 'Year' },
  { key: 'all', label: 'All' },
];

export default function RangePills({ value, onChange }) {
  return (
    <div className="range-pills" role="tablist">
      {RANGES.map((r) => (
        <button
          key={r.key}
          className={`pill${value === r.key ? ' is-active' : ''}`}
          role="tab"
          aria-selected={value === r.key}
          onClick={() => onChange(r.key)}
        >
          {r.label}
        </button>
      ))}
    </div>
  );
}
