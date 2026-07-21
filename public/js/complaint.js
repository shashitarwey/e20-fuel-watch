(async function init() {
  renderHeader('');
  await loadMeta();

  const params = new URLSearchParams(location.search);
  const id = params.get('id');
  const el = document.getElementById('detail');

  if (params.get('submitted')) {
    document.getElementById('msg').innerHTML = `
      <div class="alert-ok"><strong>Thank you — your report has been published.</strong> It appears below as an
      unverified allegation. If you kept a fuel sample, consider also filing an official complaint with the oil
      company or the Consumer Helpline (1915).</div>`;
  }

  const res = await fetch(`/api/complaints/${id}`);
  if (!res.ok) {
    el.innerHTML = '<div class="card empty">Report not found. <a href="/">Back to all reports</a></div>';
    return;
  }
  const c = await res.json();

  const photos = c.photos.map((p) => {
    const url = `/uploads/${p.filename}`;
    if (p.filename.endsWith('.pdf')) {
      return `<a href="${url}" target="_blank" class="btn-secondary" style="display:block; text-align:center; padding:40px 10px;">📄 ${escapeHtml(p.original_name || 'Document (PDF)')}</a>`;
    }
    return `<a href="${url}" target="_blank"><img src="${url}" alt="Proof photo"></a>`;
  }).join('');

  const kv = [];
  const add = (k, v) => { if (v !== null && v !== undefined && v !== '') kv.push(`<dt>${k}</dt><dd>${escapeHtml(String(v))}</dd>`); };
  add('Company', c.company);
  add('Area / locality', c.area);
  add('Landmark', c.landmark);
  add('Address', [c.address, c.city, c.district, c.state, c.pincode].filter(Boolean).join(', '));
  add('Issue type', typeLabel(c.complaint_type));
  add('What they noticed', c.observation);
  add('Fuel purchased', c.fuel_type);
  add('Vehicle', c.vehicle_type);
  add('Mileage', c.mileage_drop);
  add('Fuel sample kept', c.has_sample ? 'Yes' : null);
  add('Reported by', c.reporter);
  add('Reported on', fmtDate(c.created_at));

  const mapLink = (c.lat && c.lng)
    ? `<p style="margin-top:10px;"><a href="https://www.openstreetmap.org/?mlat=${c.lat}&mlon=${c.lng}#map=17/${c.lat}/${c.lng}" target="_blank">📍 View pinned location on map →</a></p>` : '';

  el.innerHTML = `
    <p><a href="/">← All reports</a></p>
    <span class="badge badge-allegation">ALLEGATION — Unverified citizen report</span>
    <h1 class="page-title" style="margin-top:6px;">${escapeHtml(c.pump_name)}</h1>
    <p class="page-sub">${escapeHtml([c.city, c.district, c.state].filter(Boolean).join(', '))}</p>

    <div class="detail-grid">
      <div class="card">
        <h3>Report</h3>
        ${(c.description || c.observation)
          ? `<p style="margin-top:8px; white-space:pre-wrap;">${escapeHtml(c.description || c.observation)}</p>`
          : '<p class="hint" style="margin-top:8px;">No details selected — see attached proof.</p>'}
        <h3 style="margin-top:18px;">Proof submitted</h3>
        <div class="photo-grid">${photos || '<p class="hint">No files attached.</p>'}</div>
        ${mapLink}
      </div>
      <div class="card">
        <h3 style="margin-bottom:12px;">Details</h3>
        <dl class="kv">${kv.join('')}</dl>
        <hr style="border:none; border-top:1px solid var(--border); margin:16px 0;">
        <p style="font-size:0.9rem;">Faced the same issue at this pump?</p>
        <button class="btn-secondary" id="corr-btn" style="margin-top:8px;">👥 I faced this too (${c.corroborations})</button>
        <p class="hint" style="margin-top:14px;">This report is an allegation by a member of the public, who is solely
        responsible for its content. It has not been verified by any laboratory or authority and does not establish
        wrongdoing. The platform makes no accusation. Affected businesses may
        <a href="/disclaimer.html">dispute or request takedown</a>.</p>
      </div>
    </div>`;

  document.getElementById('corr-btn').addEventListener('click', async (e) => {
    e.target.disabled = true;
    const r = await (await fetch(`/api/complaints/${id}/corroborate`, { method: 'POST' })).json();
    e.target.textContent = `👥 Thanks — recorded (${r.corroborations})`;
  });
})();
