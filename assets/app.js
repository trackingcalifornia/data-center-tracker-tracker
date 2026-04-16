/* ── CSV Parser (handles quoted fields with commas and newlines) ──── */
function loadCSV(text) {
  const result = [];
  const rows = [];
  let field = '';
  let inQuotes = false;
  let row = [];

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') {
      if (inQuotes && text[i + 1] === '"') {
        field += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      row.push(field);
      field = '';
    } else if ((ch === '\n' || ch === '\r') && !inQuotes) {
      row.push(field);
      field = '';
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
      if (ch === '\r' && text[i + 1] === '\n') i++;
    } else {
      field += ch;
    }
  }
  if (field || row.length > 0) {
    row.push(field);
    if (row.length > 1 || row[0] !== '') rows.push(row);
  }

  if (rows.length === 0) return result;
  const headers = rows[0].map(h => h.trim());

  for (let r = 1; r < rows.length; r++) {
    const obj = {};
    headers.forEach((h, i) => {
      obj[h] = (rows[r][i] || '').trim();
    });
    result.push(obj);
  }
  return result;
}

/* ── Data flags config ──────────────────────────────────────────────── */
const DATA_FLAGS = [
  { key: 'has_locations', label: 'Locations' },
  { key: 'has_power', label: 'Power' },
  { key: 'has_water', label: 'Water' },
  { key: 'has_emissions', label: 'Emissions' },
  { key: 'has_community', label: 'Community' },
  { key: 'has_permits', label: 'Permits' },
  { key: 'has_policy', label: 'Policy' },
  { key: 'has_subsidies', label: 'Subsidies' },
];

/* ── Normalize access type for badge styling ────────────────────────── */
function accessClass(access) {
  const lower = access.toLowerCase();
  if (lower.includes('proprietary')) return 'proprietary';
  if (lower.includes('freemium')) return 'freemium';
  if (lower.includes('open') || lower.includes('free')) return 'open';
  return 'open';
}

/* ── Render a single card ───────────────────────────────────────────── */
function renderCard(item) {
  const flags = DATA_FLAGS.map(f => {
    const active = item[f.key] === 'Yes';
    return `<span class="data-flag ${active ? '' : 'inactive'}">${f.label}</span>`;
  }).join('');

  const facilityCount = item.facility_count && item.facility_count !== 'N/A'
    ? `<span class="detail"><span class="detail-label">Facilities:</span> ${item.facility_count}</span>`
    : '';

  const maintainer = item.maintainer
    ? `<span class="detail"><span class="detail-label">By:</span> ${item.maintainer}</span>`
    : '';

  const coverage = item.coverage
    ? `<span class="detail"><span class="detail-label">Coverage:</span> ${item.coverage}</span>`
    : '';

  const frequency = item.update_frequency && item.update_frequency !== 'Unknown'
    ? `<span class="detail"><span class="detail-label">Updates:</span> ${item.update_frequency}</span>`
    : '';

  return `
    <div class="card" data-category="${item.category}">
      <div class="card-header">
        <div class="card-title">
          <a href="${item.url}" target="_blank" rel="noopener">${item.name}</a>
        </div>
        <div class="card-meta">
          <span class="badge badge-access-${accessClass(item.access)}">${item.access}</span>
          <span class="badge badge-category">${item.category}</span>
        </div>
      </div>
      <div class="card-body">${item.data_types_notes || item.notes || ''}</div>
      <div class="card-details">
        ${maintainer}${coverage}${facilityCount}${frequency}
      </div>
      <div class="data-flags">${flags}</div>
    </div>
  `;
}

/* ── Main app ───────────────────────────────────────────────────────── */
let allData = [];

async function init() {
  const response = await fetch('assets/tracker_catalog.csv');
  const text = await response.text();
  allData = loadCSV(text);

  // Populate filter dropdowns
  populateFilter('filter-category', 'category');
  populateFilter('filter-access', 'access');

  // Render stats
  renderStats();

  // Render cards
  renderAll();

  // Set last updated date
  const dates = allData.map(d => d.last_verified).filter(Boolean).sort();
  document.getElementById('last-updated').textContent = dates[dates.length - 1] || 'unknown';

  // Bind filter events
  document.getElementById('search').addEventListener('input', renderAll);
  document.getElementById('filter-category').addEventListener('change', renderAll);
  document.getElementById('filter-access').addEventListener('change', renderAll);
  document.getElementById('filter-data').addEventListener('change', renderAll);
}

function populateFilter(selectId, field) {
  const select = document.getElementById(selectId);
  const values = [...new Set(allData.map(d => d[field]).filter(Boolean))].sort();
  values.forEach(v => {
    const opt = document.createElement('option');
    opt.value = v;
    opt.textContent = v;
    select.appendChild(opt);
  });
}

function renderStats() {
  const total = allData.length;
  const open = allData.filter(d => {
    const a = d.access.toLowerCase();
    return a.includes('open') || a === 'free';
  }).length;
  const hasLocations = allData.filter(d => d.has_locations === 'Yes').length;
  const categories = new Set(allData.map(d => d.category)).size;

  document.getElementById('stats-bar').innerHTML = `
    <div class="stat"><span class="number">${total}</span><span class="label">Sources tracked</span></div>
    <div class="stat"><span class="number">${open}</span><span class="label">Open access</span></div>
    <div class="stat"><span class="number">${hasLocations}</span><span class="label">Have locations</span></div>
    <div class="stat"><span class="number">${categories}</span><span class="label">Categories</span></div>
  `;
}

function renderAll() {
  const search = document.getElementById('search').value.toLowerCase();
  const category = document.getElementById('filter-category').value;
  const access = document.getElementById('filter-access').value;
  const dataFilter = document.getElementById('filter-data').value;

  const filtered = allData.filter(d => {
    if (category && d.category !== category) return false;
    if (access && d.access !== access) return false;
    if (dataFilter && d[dataFilter] !== 'Yes') return false;
    if (search) {
      const haystack = [d.name, d.maintainer, d.notes, d.data_types_notes, d.coverage]
        .join(' ').toLowerCase();
      if (!haystack.includes(search)) return false;
    }
    return true;
  });

  const grid = document.getElementById('catalog-grid');
  const count = document.getElementById('results-count');

  if (filtered.length === 0) {
    grid.innerHTML = '<div class="no-results">No sources match your filters.</div>';
    count.textContent = '';
  } else {
    count.textContent = `Showing ${filtered.length} of ${allData.length} sources`;
    grid.innerHTML = filtered.map(renderCard).join('');
  }
}

init();
