import { fetchIncidents, ack } from './api.js';

const list = document.querySelector('[data-testid="incident-list"]');
const loader = document.querySelector('[data-testid="loader"]');
const empty = document.querySelector('[data-testid="empty"]');

const acked = new Set();
const pending = new Set();
let latestIncidents = [];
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

function render(incidents) {
  if (loader && loader.isConnected) loader.remove();

  if (incidents.length === 0) {
    empty.hidden = false;
    list.innerHTML = '';
    return;
  }

  empty.hidden = true;
  list.innerHTML = incidents
    .map((i) => {
      const id = escapeHtml(i.id);
      const sev = escapeHtml(i.severity);
      const what = `${escapeHtml(i.service)} · ${escapeHtml(i.region)} · ${escapeHtml(i.summary)}`;
      const openedAt = escapeHtml(i.openedAt);
      const localTime = escapeHtml(formatLocalTime(i.openedAt));
      const action = acked.has(i.id)
        ? '<span data-testid="acked" class="acked">Acked</span>'
        : `<button type="button" data-testid="ack" class="ack-btn"${pending.has(i.id) ? ' disabled' : ''}>${pending.has(i.id) ? 'Acking…' : 'Ack'}</button>`;
      return `<li data-testid="incident-row" data-id="${id}" class="row ${sev}">
        <span class="id">${id}</span>
        <span class="sev">${sev}</span>
        <span class="what">${what}</span>
        <time datetime="${openedAt}">${localTime}</time>
        <span class="action">${action}</span>
      </li>`;
    })
    .join('');
}

list.addEventListener('click', async (event) => {
  const button = event.target.closest('[data-testid="ack"]');
  if (!button) return;
  const row = button.closest('[data-testid="incident-row"]');
  const id = row?.dataset.id;
  if (!id || acked.has(id) || pending.has(id)) return;

  pending.add(id);
  render(latestIncidents);
  try {
    await ack(id);
    acked.add(id);
  } catch (err) {
    console.error('ack failed', id, err);
  } finally {
    pending.delete(id);
    render(latestIncidents);
  }
});

async function refresh() {
  if (loading) return;
  loading = true;
  try {
    const page = await fetchIncidents();
    latestIncidents = page.incidents;
    render(latestIncidents);
  } catch (err) {
    console.error('refresh failed', err);
  } finally {
    loading = false;
  }
}

await refresh();
setInterval(refresh, 2000);
