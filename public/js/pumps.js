let map, markersLayer;

async function loadMap() {
  const data = await (await fetch('/api/map')).json();
  markersLayer.clearLayers();
  for (const r of data.items) {
    const m = L.marker([r.lat, r.lng]);
    m.bindPopup(`
      <strong>${escapeHtml(r.pump_name)}</strong><br>
      ${escapeHtml(r.company)} — ${escapeHtml([r.city, r.state].filter(Boolean).join(', '))}<br>
      <em>${escapeHtml(typeLabel(r.complaint_type))}</em> (allegation, unverified)<br>
      <a href="/complaint.html?id=${r.id}">View report →</a>`);
    markersLayer.addLayer(m);
  }
}

async function loadPumps() {
  const params = new URLSearchParams();
  const state = document.getElementById('f-state').value;
  const company = document.getElementById('f-company').value;
  if (state) params.set('state', state);
  if (company) params.set('company', company);

  const data = await (await fetch(`/api/pumps?${params}`)).json();
  const tbody = document.getElementById('pump-rows');

  if (!data.items.length) {
    tbody.innerHTML = '<tr><td colspan="7" class="empty">No pumps reported yet for these filters.</td></tr>';
    return;
  }

  tbody.innerHTML = data.items.map((p) => `
    <tr>
      <td data-label="Pump"><a href="/?q=${encodeURIComponent(p.pump_name)}"><strong>${escapeHtml(p.pump_name)}</strong></a></td>
      <td data-label="Company">${escapeHtml(p.company)}</td>
      <td data-label="Location">${escapeHtml([p.city, p.district, p.state].filter(Boolean).join(', '))}</td>
      <td data-label="Reports"><span class="count-pill">${p.report_count}</span></td>
      <td data-label="Adulteration allegations">${p.adulteration_allegations}</td>
      <td data-label="Mileage reports">${p.mileage_reports}</td>
      <td data-label="Latest report">${fmtDate(p.latest_report)}</td>
    </tr>`).join('');
}

(async function init() {
  renderHeader('pumps');
  const meta = await loadMeta();
  fillSelect(document.getElementById('f-state'), meta.states, 'All states');
  fillSelect(document.getElementById('f-company'), meta.companies, 'All companies');

  map = L.map('map').setView([22.9734, 78.6569], 5);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap contributors',
  }).addTo(map);
  markersLayer = L.layerGroup().addTo(map);

  for (const id of ['f-state', 'f-company']) {
    document.getElementById(id).addEventListener('change', loadPumps);
  }
  document.getElementById('f-clear').addEventListener('click', () => {
    document.getElementById('f-state').value = '';
    document.getElementById('f-company').value = '';
    loadPumps();
  });

  loadMap();
  loadPumps();
})();
