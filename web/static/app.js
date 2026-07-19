// ── Happy Plant — app glue ─────────────────────────────────────────────────
// Ties the API, the plant picker, the 3D scene and the SVG graph together.
// Vanilla JS, no framework.

import { createScene } from '/scene.js';
import { renderGraph } from '/graph.js';

const RANGE_LABELS = {
  week: 'last 7 days',
  month: 'last 30 days',
  '3months': 'last 3 months',
  year: 'last year',
  all: 'all time',
};
const STORE_KEY = 'happyplant.selectedPlant';
const POLL_MS = 10000;

const els = {
  emoji: document.getElementById('plant-emoji'),
  name: document.getElementById('plant-name'),
  location: document.getElementById('plant-location'),
  select: document.getElementById('plant-select'),
  moisture: document.getElementById('moisture-value'),
  statusPill: document.getElementById('status-pill'),
  temp: document.getElementById('stat-temp'),
  humidity: document.getElementById('stat-humidity'),
  graphWrap: document.getElementById('graph-wrap'),
  graphRange: document.getElementById('graph-range'),
  pills: document.getElementById('range-pills'),
};

const scene = createScene(document.getElementById('scene'));

let plants = [];
let currentId = null;
let currentRange = 'week';
let threshold = 30;
let pollTimer = null;

const STATUS_TEXT = {
  healthy: 'Healthy',
  needs_water: 'Needs water',
  unknown: 'Waiting for data…',
};

async function getJSON(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} → ${res.status}`);
  return res.json();
}

function setStatus(status) {
  els.statusPill.dataset.status = status || 'unknown';
  els.statusPill.textContent = STATUS_TEXT[status] || STATUS_TEXT.unknown;
}

function applyLatest(latest, status) {
  if (latest && typeof latest.moisture === 'number') {
    els.moisture.textContent = Math.round(latest.moisture);
    scene.setMoisture(latest.moisture);
    els.temp.textContent = latest.temperature != null
      ? `${Math.round(latest.temperature)}°` : '--°';
    els.humidity.textContent = latest.humidity != null
      ? `${Math.round(latest.humidity)} %rh` : '-- %rh';
  } else {
    els.moisture.textContent = '--';
  }
  setStatus(status);
}

function selectPlantMeta(id) {
  const p = plants.find((x) => x.id === id);
  if (!p) return;
  els.emoji.textContent = p.emoji || '🌱';
  els.name.textContent = p.name || id;
  els.location.textContent = p.location || '';
}

async function loadHistory() {
  if (!currentId) return;
  els.graphRange.textContent = RANGE_LABELS[currentRange] || '';
  try {
    const data = await getJSON(
      `/api/plants/${encodeURIComponent(currentId)}/history?range=${currentRange}`,
    );
    renderGraph(els.graphWrap, data, { range: currentRange, threshold });
  } catch (err) {
    console.error(err);
  }
}

async function pollLatest() {
  if (!currentId) return;
  try {
    const data = await getJSON(`/api/plants/${encodeURIComponent(currentId)}/latest`);
    applyLatest(data.latest, data.status);
  } catch (err) {
    console.error(err);
  }
}

function startPolling() {
  if (pollTimer) clearInterval(pollTimer);
  pollLatest();
  pollTimer = setInterval(pollLatest, POLL_MS);
}

async function selectPlant(id) {
  currentId = id;
  localStorage.setItem(STORE_KEY, id);
  els.select.value = id;
  selectPlantMeta(id);

  // Show the reading we already have from /api/plants immediately…
  const p = plants.find((x) => x.id === id);
  if (p) applyLatest(p.latest, p.status);

  // …then refresh live value + history.
  startPolling();
  await loadHistory();
}

function buildPicker() {
  els.select.textContent = '';
  for (const p of plants) {
    const opt = document.createElement('option');
    opt.value = p.id;
    opt.textContent = `${p.emoji || '🌱'}  ${p.name}`;
    els.select.appendChild(opt);
  }
}

async function init() {
  // Range pills
  els.pills.addEventListener('click', (e) => {
    const btn = e.target.closest('.pill');
    if (!btn) return;
    for (const b of els.pills.querySelectorAll('.pill')) b.classList.remove('is-active');
    btn.classList.add('is-active');
    currentRange = btn.dataset.range;
    loadHistory();
  });

  // Plant picker
  els.select.addEventListener('change', () => selectPlant(els.select.value));

  try {
    const data = await getJSON('/api/plants');
    plants = data.plants || [];
    threshold = data.threshold ?? 30;
  } catch (err) {
    console.error('Could not load plants', err);
    setStatus('unknown');
    return;
  }

  if (plants.length === 0) {
    els.name.textContent = 'No plants yet';
    setStatus('unknown');
    return;
  }

  buildPicker();

  const saved = localStorage.getItem(STORE_KEY);
  const startId = plants.some((p) => p.id === saved) ? saved : plants[0].id;
  await selectPlant(startId);
}

init();
