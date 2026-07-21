let page = 1;

async function loadStats() {
  const s = await (await fetch('/api/stats')).json();
  document.getElementById('stats').innerHTML = `
    <div class="stat"><div class="num">${s.total}</div><div class="label">Total allegations</div></div>
    <div class="stat"><div class="num">${s.pumps}</div><div class="label">Pumps reported</div></div>
    <div class="stat"><div class="num">${s.last30}</div><div class="label">Reports in last 30 days</div></div>
    <div class="stat"><div class="num">${s.byState[0] ? escapeHtml(s.byState[0].state) : '—'}</div><div class="label">Most-reported state</div></div>
  `;
}

function complaintCard(c) {
  const mileage = (c.mileage_drop && c.mileage_drop !== 'No drop noticed')
    ? `<span>📉 ${escapeHtml(c.mileage_drop)}</span>` : '';
  return `
    <article class="complaint-card">
      <span class="badge badge-allegation">ALLEGATION — Unverified</span>
      <span class="badge badge-type">${escapeHtml(typeLabel(c.complaint_type))}</span>
      ${c.has_sample ? '<span class="badge badge-sample">🧪 Reporter kept a fuel sample</span>' : ''}
      <h3><a href="/complaint.html?id=${c.id}">${escapeHtml(c.pump_name)}</a></h3>
      <div class="meta">
        <span class="badge badge-company">${escapeHtml(c.company)}</span>
        &nbsp;${[c.area, c.landmark, c.city, c.district, c.state].filter(Boolean).map(escapeHtml).join(', ')}
      </div>
      ${(() => {
        const d = c.description || c.observation;
        return d ? `<p class="desc">${escapeHtml(d.length > 260 ? d.slice(0, 260) + '…' : d)}</p>` : '';
      })()}
      <div class="card-footer">
        <span>🗓 Reported by <strong>${escapeHtml(c.reporter)}</strong> on ${fmtDate(c.created_at)}</span>
        ${c.vehicle_type ? `<span>🛵 ${escapeHtml(c.vehicle_type)}</span>` : ''}
        ${c.photo_count ? `<span>📷 ${c.photo_count} photo${c.photo_count > 1 ? 's' : ''}</span>` : ''}
        ${mileage}
        <span>👥 ${c.corroborations} people faced this too</span>
        <a href="/complaint.html?id=${c.id}">View details →</a>
      </div>
    </article>`;
}

async function loadList() {
  const params = new URLSearchParams({ page });
  const q = document.getElementById('f-q').value.trim();
  const state = document.getElementById('f-state').value;
  const district = document.getElementById('f-district').value;
  const company = document.getElementById('f-company').value;
  const type = document.getElementById('f-type').value;
  if (q) params.set('q', q);
  if (state) params.set('state', state);
  if (district && district !== 'Other / not listed') params.set('district', district);
  if (company) params.set('company', company);
  if (type) params.set('type', type);

  const data = await (await fetch(`/api/complaints?${params}`)).json();
  const list = document.getElementById('list');

  if (!data.items.length) {
    list.innerHTML = '<div class="card empty">No reports match these filters yet. <a href="/submit.html">Be the first to report an issue.</a></div>';
    document.getElementById('pager').innerHTML = '';
    return;
  }

  list.innerHTML = data.items.map(complaintCard).join('');

  const pages = Math.ceil(data.total / data.per_page);
  const pager = document.getElementById('pager');
  if (pages > 1) {
    pager.innerHTML = `
      <button class="btn-secondary" id="pg-prev" ${page <= 1 ? 'disabled' : ''}>← Prev</button>
      <span>Page ${page} of ${pages}</span>
      <button class="btn-secondary" id="pg-next" ${page >= pages ? 'disabled' : ''}>Next →</button>`;
    document.getElementById('pg-prev').addEventListener('click', () => { page--; loadList(); });
    document.getElementById('pg-next').addEventListener('click', () => { page++; loadList(); });
  } else {
    pager.innerHTML = '';
  }
}

(async function init() {
  renderHeader('home');
  const meta = await loadMeta();
  fillSelect(document.getElementById('f-state'), meta.states, 'All states');
  fillSelect(document.getElementById('f-company'), meta.companies, 'All companies');
  fillSelect(document.getElementById('f-type'), meta.complaintTypes, 'All issue types', true);

  document.getElementById('f-state').addEventListener('change', async (e) => {
    const dEl = document.getElementById('f-district');
    if (e.target.value) await fillDistricts(dEl, e.target.value, 'All districts');
    else { dEl.innerHTML = '<option value="">All districts</option>'; dEl.disabled = true; }
  });

  for (const id of ['f-state', 'f-district', 'f-company', 'f-type']) {
    document.getElementById(id).addEventListener('change', () => { page = 1; loadList(); });
  }
  let t;
  document.getElementById('f-q').addEventListener('input', () => {
    clearTimeout(t); t = setTimeout(() => { page = 1; loadList(); }, 350);
  });
  document.getElementById('f-clear').addEventListener('click', () => {
    for (const id of ['f-q', 'f-state', 'f-company', 'f-type']) document.getElementById(id).value = '';
    const dEl = document.getElementById('f-district');
    dEl.innerHTML = '<option value="">All districts</option>';
    dEl.disabled = true;
    page = 1; loadList();
  });

  loadStats();
  loadList();
})();
