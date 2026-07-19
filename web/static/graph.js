// ── Happy Plant — bespoke SVG moisture graph ───────────────────────────────
// No charting library: a smooth moss line with a gradient area fill, drawn by
// hand into an SVG. render(container, data, opts) redraws on range change.
//
// data: { t: [unixSeconds...], moisture: [pct|null...] }

const NS = 'http://www.w3.org/2000/svg';

// Fixed internal viewBox; the SVG scales responsively to the container.
const VW = 320;
const VH = 170;
const PAD = { top: 14, right: 8, bottom: 22, left: 26 };

function el(name, attrs = {}) {
  const node = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node;
}

// Catmull-Rom → cubic Bézier for a smooth line through the points.
function smoothPath(pts) {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M${pts[0].x},${pts[0].y}`;
  let d = `M${pts[0].x},${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] || p2;
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;
    d += `C${c1x},${c1y} ${c2x},${c2y} ${p2.x},${p2.y}`;
  }
  return d;
}

function fmtDate(unix, range) {
  const d = new Date(unix * 1000);
  if (range === 'week') {
    return d.toLocaleDateString(undefined, { weekday: 'short' });
  }
  if (range === 'year' || range === 'all') {
    return d.toLocaleDateString(undefined, { month: 'short', year: '2-digit' });
  }
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function renderGraph(container, data, opts = {}) {
  const range = opts.range || 'week';
  container.textContent = '';

  // Filter out empty buckets.
  const points = [];
  for (let i = 0; i < data.t.length; i++) {
    if (typeof data.moisture[i] === 'number') {
      points.push({ t: data.t[i], v: data.moisture[i] });
    }
  }

  if (points.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'graph-empty';
    empty.textContent = 'No readings yet for this range';
    container.appendChild(empty);
    return;
  }

  const svg = el('svg', { viewBox: `0 0 ${VW} ${VH}`, preserveAspectRatio: 'none' });

  // Scales. Y is soil moisture %, framed a little beyond the data for headroom.
  const tMin = points[0].t;
  const tMax = points[points.length - 1].t;
  const tSpan = Math.max(1, tMax - tMin);
  const innerW = VW - PAD.left - PAD.right;
  const innerH = VH - PAD.top - PAD.bottom;

  const yMin = 0;
  const yMax = 100;
  const sx = (t) => PAD.left + ((t - tMin) / tSpan) * innerW;
  const sy = (v) => PAD.top + (1 - (v - yMin) / (yMax - yMin)) * innerH;

  // ── Gridlines + y labels at 0/50/100 ────────────────────────────────
  for (const gy of [0, 50, 100]) {
    const y = sy(gy);
    svg.appendChild(el('line', {
      x1: PAD.left, y1: y, x2: VW - PAD.right, y2: y,
      stroke: '#ece2d2', 'stroke-width': 1,
    }));
    const label = el('text', {
      x: PAD.left - 6, y: y + 3, 'text-anchor': 'end',
      'font-size': 9, fill: '#b3a48f',
    });
    label.textContent = gy;
    svg.appendChild(label);
  }

  // Threshold line (needs-water level), dashed terracotta.
  if (typeof opts.threshold === 'number') {
    const y = sy(opts.threshold);
    svg.appendChild(el('line', {
      x1: PAD.left, y1: y, x2: VW - PAD.right, y2: y,
      stroke: '#c06b4c', 'stroke-width': 1, 'stroke-dasharray': '3 3',
      opacity: 0.55,
    }));
  }

  const pts = points.map((p) => ({ x: sx(p.t), y: sy(p.v) }));
  const linePath = smoothPath(pts);

  // ── Gradient fill under the line ────────────────────────────────────
  const defs = el('defs');
  const grad = el('linearGradient', {
    id: 'mossFill', x1: 0, y1: 0, x2: 0, y2: 1,
  });
  grad.appendChild(el('stop', { offset: '0%', 'stop-color': '#6b8e5a', 'stop-opacity': 0.45 }));
  grad.appendChild(el('stop', { offset: '100%', 'stop-color': '#6b8e5a', 'stop-opacity': 0.02 }));
  defs.appendChild(grad);
  svg.appendChild(defs);

  const baseY = sy(yMin);
  const areaD = `${linePath} L${pts[pts.length - 1].x},${baseY} L${pts[0].x},${baseY} Z`;
  svg.appendChild(el('path', { d: areaD, fill: 'url(#mossFill)', stroke: 'none' }));

  // The line itself.
  svg.appendChild(el('path', {
    d: linePath, fill: 'none', stroke: '#6b8e5a',
    'stroke-width': 2.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
  }));

  // Endpoint dot at the most recent value.
  const last = pts[pts.length - 1];
  svg.appendChild(el('circle', { cx: last.x, cy: last.y, r: 3.5, fill: '#557046' }));

  // ── X labels: first, middle, last ───────────────────────────────────
  const labelIdx = [0, Math.floor(points.length / 2), points.length - 1];
  const seen = new Set();
  for (const idx of labelIdx) {
    if (seen.has(idx)) continue;
    seen.add(idx);
    const p = points[idx];
    const anchor = idx === 0 ? 'start' : idx === points.length - 1 ? 'end' : 'middle';
    const label = el('text', {
      x: sx(p.t), y: VH - 6, 'text-anchor': anchor,
      'font-size': 9, fill: '#b3a48f',
    });
    label.textContent = fmtDate(p.t, range);
    svg.appendChild(label);
  }

  container.appendChild(svg);
}
