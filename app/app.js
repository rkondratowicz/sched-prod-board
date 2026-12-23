import { fetchIncidents, ack } from './api.js';

const list = document.querySelector('[data-testid="incident-list"]');
const loader = document.querySelector('[data-testid="loader"]');
const empty = document.querySelector('[data-testid="empty"]');
const panel = document.querySelector('[data-testid="incident-panel"]');

const acked = new Set();
const pending = new Set();
const incidentsById = new Map();
const rowById = new Map();
let selectedId = null;
let loading = false;

const timeFormatter = new Intl.DateTimeFormat(undefined, {
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatLocalTime(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return timeFormatter.format(date);
}

function createRowElement(i) {
  const li = document.createElement('li');
  li.dataset.testid = 'incident-row';
  li.dataset.id = i.id;
  li.className = `row ${i.severity}`;
  const id = escapeHtml(i.id);
  const sev = escapeHtml(i.severity);
  const what = `${escapeHtml(i.service)} · ${escapeHtml(i.region)} · ${escapeHtml(i.summary)}`;
  const openedAt = escapeHtml(i.openedAt);
  const localTime = escapeHtml(formatLocalTime(i.openedAt));
  li.innerHTML = `
    <span class="id">${id}</span>
    <span class="sev">${sev}</span>
    <span class="what">${what}</span>
    <time datetime="${openedAt}">${localTime}</time>
    <span class="status">${acked.has(i.id) ? '<span data-testid="acked" class="acked">Acked</span>' : ''}</span>
  `;
  return li;
}

function syncRowState(id) {
  const row = rowById.get(id);
  if (!row) return;
  row.classList.toggle('selected', selectedId === id);
  const statusEl = row.querySelector('.status');
  if (statusEl) {
    statusEl.innerHTML = acked.has(id) ? '<span data-testid="acked" class="acked">Acked</span>' : '';
  }
}

function renderPanel() {
  if (!selectedId || !incidentsById.has(selectedId)) {
    panel.hidden = true;
    panel.innerHTML = '';
    return;
  }

  const i = incidentsById.get(selectedId);
  const id = escapeHtml(i.id);
  const sev = escapeHtml(i.severity);
  const meta = `${sev} · ${escapeHtml(i.service)} · ${escapeHtml(i.region)}`;
  const summary = escapeHtml(i.summary);
  const openedAt = escapeHtml(i.openedAt);
  const localTime = escapeHtml(formatLocalTime(i.openedAt));
  const action = acked.has(i.id)
    ? '<span class="acked">Acked</span>'
    : `<button type="button" data-testid="panel-ack" class="ack-btn"${pending.has(i.id) ? ' disabled' : ''}>${pending.has(i.id) ? 'Acking…' : `Ack ${id}`}</button>`;

  panel.hidden = false;
  panel.innerHTML = `
    <div class="panel-head">
      <span class="panel-id">${id}</span>
      <button type="button" class="panel-close" aria-label="Close panel">×</button>
    </div>
    <p class="panel-meta">${meta}</p>
    <p class="panel-summary">${summary}</p>
    <time class="panel-time" datetime="${openedAt}">${localTime}</time>
    <div class="panel-action">${action}</div>
  `;
}

function render(incidents) {
  if (loader && loader.isConnected) loader.remove();

  if (incidents.length === 0) {
    empty.hidden = false;
    return;
  }

  empty.hidden = true;
  const newFragment = document.createDocumentFragment();
  for (const i of incidents) {
    incidentsById.set(i.id, i);
    if (!rowById.has(i.id)) {
      const li = createRowElement(i);
      rowById.set(i.id, li);
      newFragment.appendChild(li);
    }
  }
  if (newFragment.childNodes.length > 0) {
    list.prepend(newFragment);
  }
  if (selectedId) {
    syncRowState(selectedId);
    renderPanel();
  }
}

list.addEventListener('click', (event) => {
  const row = event.target.closest('[data-testid="incident-row"]');
  if (!row) return;
  const id = row.dataset.id;
  if (!id) return;
  const prev = selectedId;
  selectedId = id;
  if (prev && prev !== selectedId) syncRowState(prev);
  syncRowState(selectedId);
  renderPanel();
});

panel.addEventListener('click', async (event) => {
  if (event.target.closest('.panel-close')) {
    const prev = selectedId;
    selectedId = null;
    if (prev) syncRowState(prev);
    renderPanel();
    return;
  }

  const button = event.target.closest('[data-testid="panel-ack"]');
  if (!button || !selectedId) return;
  const id = selectedId;
  if (acked.has(id) || pending.has(id)) return;

  pending.add(id);
  renderPanel();
  try {
    await ack(id);
    acked.add(id);
  } catch (err) {
    console.error('ack failed', id, err);
  } finally {
    pending.delete(id);
    syncRowState(id);
    renderPanel();
  }
});

async function refresh() {
  if (loading) return;
  loading = true;
  try {
    const page = await fetchIncidents();
    render(page.incidents);
  } catch (err) {
    console.error('refresh failed', err);
  } finally {
    loading = false;
  }
}

await refresh();
setInterval(refresh, 2000);
