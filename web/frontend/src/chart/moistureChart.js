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
const CARD = '#fffaf2';
const HEIGHT = 170;

// Y ticks land on one of these increments, at most 4 intervals across the axis,
// so the auto-fitted range still reads as round numbers.
const Y_STEPS = [5, 10, 20, 25, 50];

const HOUR = 3600;
const DAY = 86400;

// Tick granularity follows the span the chart actually covers, not the range
// button. A "week" view on a plant deployed 20 minutes ago spans minutes, and
// labelling every tick "Mon 20" tells the reader nothing.
function fmtTick(unix, span) {
  const d = new Date(unix * 1000);
  if (span <= 2 * DAY) {
    // Within a couple of days the clock is what varies; midnight ticks carry
    // the date so the reader can still tell the days apart.
    const time = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    if (span > 12 * HOUR && d.getHours() === 0 && d.getMinutes() === 0) {
      return d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric' });
    }
    return time;
  }
  if (span <= 14 * DAY) {
    // Weekday alone repeats every 7 days — pair it with the day of month.
    return `${d.toLocaleDateString(undefined, { weekday: 'short' })} ${d.getDate()}`;
  }
  if (span <= 200 * DAY) {
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  }
  return d.toLocaleDateString(undefined, { month: 'short', year: '2-digit' });
}

function fmtStamp(unix, span) {
  const d = new Date(unix * 1000);
  const day = d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  if (span > 200 * DAY) return day;
  const time = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  return `${day} · ${time}`;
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

// Fit the axis to the visible readings instead of a fixed 0–100: soil moisture
// usually lives in a narrow band, and pinning to the full scale flattens it into
// a straight line. Snapped outward to round numbers.
function fitY(lo, hi, threshold) {
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return [0, 100];

  // Flat data would otherwise snap to a zero-height band.
  const MIN_SPAN = 10;
  if (hi - lo < MIN_SPAN) {
    const mid = (lo + hi) / 2;
    lo = mid - MIN_SPAN / 2;
    hi = mid + MIN_SPAN / 2;
  }

  // Pull the threshold in so the dashed line stays visible — but only while it
  // is near the data. A plant sitting at 85% with a 30% threshold would
  // otherwise drag the axis back to full scale and undo the fit; there the
  // line stays off-screen and the reading speaks for itself.
  if (typeof threshold === 'number') {
    const span = hi - lo;
    const wLo = Math.min(lo, threshold);
    const wHi = Math.max(hi, threshold);
    if (wHi - wLo <= span * 2.5) { lo = wLo; hi = wHi; }
  }

  const pad = (hi - lo) * 0.15;
  lo = Math.max(0, lo - pad);
  hi = Math.min(100, hi + pad);

  for (const step of Y_STEPS) {
    const a = Math.max(0, Math.floor(lo / step) * step);
    const b = Math.min(100, Math.ceil(hi / step) * step);
    if ((b - a) / step <= 4) return [a, b];
  }
  return [0, 100];
}

function sameData(a, b) {
  if (!a || !b) return false;
  for (let s = 0; s < 2; s++) {
    if (a[s].length !== b[s].length) return false;
    for (let i = 0; i < a[s].length; i++) {
      if (a[s][i] !== b[s][i]) return false;
    }
  }
  return true;
}

export function createChart(el) {
  let chart = null;
  let range = 'week';
  let span = 7 * DAY;   // seconds actually covered by the plotted data
  let threshold = null;
  // Live polling pushes data every 10s. Holding it while a finger is down keeps
  // a redraw from yanking the tooltip out from under whoever is reading it.
  let scrubbing = false;
  let pending = null;

  function applyData(uData) {
    if (!chart) {
      chart = new uPlot(makeOpts(el.clientWidth || 320), uData, el);
    } else if (!sameData(chart.data, uData)) {
      chart.setData(uData);
    }
  }

  // Threshold: a faint wash over the dry zone plus the dashed cutoff line. The
  // wash is drawn in drawClear (before the series) so it sits under the area.
  const thresholdPlugin = {
    hooks: {
      drawClear: [
        (u) => {
          if (typeof threshold !== 'number') return;
          const yT = Math.round(u.valToPos(threshold, 'y', true));
          const bottom = u.bbox.top + u.bbox.height;
          if (yT >= bottom) return;
          const ctx = u.ctx;
          ctx.save();
          ctx.fillStyle = 'rgba(192, 107, 76, 0.05)';
          ctx.fillRect(u.bbox.left, Math.max(yT, u.bbox.top), u.bbox.width, bottom - Math.max(yT, u.bbox.top));
          ctx.restore();
        },
      ],
      draw: [
        (u) => {
          if (typeof threshold !== 'number') return;
          const y = Math.round(u.valToPos(threshold, 'y', true));
          // fitY may leave the threshold off-scale; don't paint outside the box.
          if (y < u.bbox.top || y > u.bbox.top + u.bbox.height) return;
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

  // Tooltip: one HTML node parked in u.over, moved on every cursor update.
  // Works identically for mouse hover and touch scrubbing — uPlot's cursor is
  // pointer-based, so a finger drag drives the same hook.
  const tooltipPlugin = () => {
    let tip, valEl, stampEl;

    function place(u, idx) {
      const left = u.valToPos(u.data[0][idx], 'x');
      const top = u.valToPos(u.data[1][idx], 'y');
      // Centre on the hairline, then clamp inside the plot box so it is never
      // clipped at the edges; near the top it drops below the point instead.
      const w = tip.offsetWidth;
      const h = tip.offsetHeight;
      const x = Math.max(2, Math.min(left - w / 2, u.over.clientWidth - w - 2));
      const above = top - h - 12;
      const y = above < 2 ? top + 12 : above;
      tip.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    }

    return {
      hooks: {
        init: [
          (u) => {
            tip = document.createElement('div');
            tip.className = 'chart-tip';
            valEl = document.createElement('span');
            valEl.className = 'chart-tip-val';
            stampEl = document.createElement('span');
            stampEl.className = 'chart-tip-stamp';
            tip.appendChild(valEl);
            tip.appendChild(stampEl);
            u.over.appendChild(tip);
          },
        ],
        setCursor: [
          (u) => {
            const idx = u.cursor.idx;
            const y = idx != null ? u.data[1][idx] : null;
            scrubbing = idx != null;
            if (idx == null || y == null) {
              tip.classList.remove('is-on');
              // Pointer left — safe to land whatever the poll delivered mid-read.
              if (pending) { const p = pending; pending = null; applyData(p); }
              return;
            }
            // textContent, not innerHTML — values come off the API.
            valEl.textContent = `${Math.round(y)}%`;
            stampEl.textContent = fmtStamp(u.data[0][idx], span);
            tip.classList.add('is-on');
            place(u, idx);
          },
        ],
      },
    };
  };

  function makeOpts(width) {
    return {
      width,
      height: HEIGHT,
      legend: { show: false },
      cursor: {
        x: true,
        y: false,
        // Scrubbing reads values; it must never zoom the scale out from under
        // a finger drag.
        drag: { x: false, y: false, setScale: false },
        points: {
          size: 9,
          width: 2.5,
          stroke: () => MOSS_LO,
          fill: () => CARD,
        },
      },
      scales: {
        x: { time: true },
        y: {
          range: (u, dataMin, dataMax) => fitY(dataMin, dataMax, threshold),
        },
      },
      axes: [
        {
          stroke: LABEL,
          font: '10px system-ui, sans-serif',
          grid: { stroke: GRID, width: 1 },
          ticks: { stroke: GRID, width: 1, size: 4 },
          values: (u, splits) => splits.map((s) => fmtTick(s, span)),
        },
        {
          stroke: LABEL,
          font: '10px system-ui, sans-serif',
          size: 34,
          grid: { stroke: GRID, width: 1, dash: [2, 4] },
          ticks: { show: false },
          incrs: Y_STEPS,
          values: (u, splits) => splits.map((v) => `${v}%`),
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
      plugins: [thresholdPlugin, tooltipPlugin()],
    };
  }

  const ro = new ResizeObserver(() => {
    if (chart) chart.setSize({ width: el.clientWidth || 320, height: HEIGHT });
  });
  ro.observe(el);

  return {
    setThreshold(t) {
      threshold = typeof t === 'number' ? t : null;
      // The y range depends on the threshold, so refit rather than just redraw.
      if (chart) chart.setData(chart.data);
    },
    /** data: { t:[unixSeconds...], moisture:[pct|null...] }, r: range key */
    setData(data, r) {
      const rangeChanged = r && r !== range;
      range = r || 'week';
      const xs = Array.isArray(data.t) ? data.t : [];
      const ys = Array.isArray(data.moisture) ? data.moisture : [];
      const uData = [xs, ys];

      // One bucket still covers a real slice of time, so floor the span at the
      // bucket width — otherwise a single-point chart formats as span 0.
      const covered = xs.length > 1 ? xs[xs.length - 1] - xs[0] : 0;
      span = Math.max(covered, data.bucket || 0, 60);

      // A range switch is the reader's own action — apply it immediately even
      // mid-scrub. Only background polls get deferred.
      if (scrubbing && !rangeChanged) {
        pending = uData;
        return;
      }
      pending = null;
      applyData(uData);
    },
    destroy() {
      ro.disconnect();
      if (chart) { chart.destroy(); chart = null; }
    },
  };
}
