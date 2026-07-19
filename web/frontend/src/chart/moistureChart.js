// ── Happy Plant — moisture chart (uPlot, framework-agnostic) ───────────────
// createChart(el) returns an imperative handle owned by the React <MoistureChart>
// component. One uPlot instance per mount; setData/setThreshold update it,
// destroy() tears it down. A ResizeObserver keeps it fluid to its container.

import uPlot from 'uplot';

// Palette — kept in sync with styles/index.css.
const MOSS = '#6b8e5a';
const MOSS_LO = '#557046';
const CLAY = '#c06b4c';
const GRID = '#ece2d2';
const LABEL = '#b3a48f';
const HEIGHT = 170;

function fmtTick(unix, range) {
  const d = new Date(unix * 1000);
  if (range === 'week') {
    return d.toLocaleDateString(undefined, { weekday: 'short' });
  }
  if (range === 'year' || range === 'all') {
    return d.toLocaleDateString(undefined, { month: 'short', year: '2-digit' });
  }
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function mossFill(u) {
  const { ctx, bbox } = u;
  const g = ctx.createLinearGradient(0, bbox.top, 0, bbox.top + bbox.height);
  g.addColorStop(0, 'rgba(107, 142, 90, 0.45)');
  g.addColorStop(1, 'rgba(107, 142, 90, 0.02)');
  return g;
}

function lastPointFilter(u, seriesIdx) {
  const ys = u.data[seriesIdx];
  for (let i = ys.length - 1; i >= 0; i--) {
    if (ys[i] != null) return [i];
  }
  return [];
}

export function createChart(el) {
  let chart = null;
  let range = 'week';
  let threshold = null;

  const thresholdPlugin = {
    hooks: {
      draw: [
        (u) => {
          if (typeof threshold !== 'number') return;
          const y = Math.round(u.valToPos(threshold, 'y', true));
          const dpr = Math.max(1, Math.round(window.devicePixelRatio || 1));
          const ctx = u.ctx;
          ctx.save();
          ctx.strokeStyle = CLAY;
          ctx.globalAlpha = 0.55;
          ctx.lineWidth = dpr;
          ctx.setLineDash([3 * dpr, 3 * dpr]);
          ctx.beginPath();
          ctx.moveTo(u.bbox.left, y);
          ctx.lineTo(u.bbox.left + u.bbox.width, y);
          ctx.stroke();
          ctx.restore();
        },
      ],
    },
  };

  function makeOpts(width) {
    return {
      width,
      height: HEIGHT,
      legend: { show: false },
      cursor: { show: false },
      scales: { x: { time: true }, y: { range: [0, 100] } },
      axes: [
        {
          stroke: LABEL,
          font: '10px system-ui, sans-serif',
          grid: { stroke: GRID, width: 1 },
          ticks: { stroke: GRID, width: 1, size: 4 },
          values: (u, splits) => splits.map((s) => fmtTick(s, range)),
        },
        {
          stroke: LABEL,
          font: '10px system-ui, sans-serif',
          size: 32,
          grid: { stroke: GRID, width: 1 },
          ticks: { show: false },
          splits: [0, 50, 100],
        },
      ],
      series: [
        {},
        {
          stroke: MOSS,
          width: 2.5,
          fill: mossFill,
          spanGaps: false,
          points: {
            show: true,
            size: 7,
            fill: MOSS_LO,
            stroke: MOSS_LO,
            width: 0,
            filter: lastPointFilter,
          },
        },
      ],
      plugins: [thresholdPlugin],
    };
  }

  const ro = new ResizeObserver(() => {
    if (chart) chart.setSize({ width: el.clientWidth || 320, height: HEIGHT });
  });
  ro.observe(el);

  return {
    setThreshold(t) {
      threshold = typeof t === 'number' ? t : null;
      if (chart) chart.redraw();
    },
    /** data: { t:[unixSeconds...], moisture:[pct|null...] }, r: range key */
    setData(data, r) {
      range = r || 'week';
      const xs = Array.isArray(data.t) ? data.t : [];
      const ys = Array.isArray(data.moisture) ? data.moisture : [];
      const uData = [xs, ys];

      if (!chart) {
        chart = new uPlot(makeOpts(el.clientWidth || 320), uData, el);
      } else {
        chart.setData(uData);
      }
    },
    destroy() {
      ro.disconnect();
      if (chart) { chart.destroy(); chart = null; }
    },
  };
}
