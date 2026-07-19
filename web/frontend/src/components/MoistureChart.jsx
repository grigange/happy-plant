import { useEffect, useRef } from 'react';
import { createChart } from '../chart/moistureChart';

// Declarative wrapper around the imperative uPlot chart. uPlot mounts into its
// own host div (which React never fills), so the two never fight over the DOM.
export default function MoistureChart({ data, range, threshold }) {
  const hostRef = useRef(null);
  const chartRef = useRef(null);

  const hasData = !!data
    && Array.isArray(data.moisture)
    && data.moisture.some((v) => typeof v === 'number');

  useEffect(() => {
    const chart = createChart(hostRef.current);
    chartRef.current = chart;
    return () => { chart.destroy(); chartRef.current = null; };
  }, []);

  useEffect(() => {
    if (chartRef.current) chartRef.current.setThreshold(threshold);
  }, [threshold]);

  useEffect(() => {
    if (chartRef.current && hasData) chartRef.current.setData(data, range);
  }, [data, range, hasData]);

  return (
    <div className="graph-wrap">
      <div className="uplot-host" ref={hostRef} style={{ display: hasData ? 'block' : 'none' }} />
      {!hasData && <div className="graph-empty">No readings yet for this range</div>}
    </div>
  );
}
