// Shared helpers used by all pages
const API = '';

let META = null;
async function loadMeta() {
  if (!META) META = await (await fetch(`${API}/api/meta`)).json();
  return META;
}

let DISTRICTS = null;
async function loadDistricts() {
  if (!DISTRICTS) DISTRICTS = await (await fetch(`${API}/api/districts`)).json();
  return DISTRICTS;
}

// Populate a district <select> for the chosen state (adds an "Other / not listed" option)
async function fillDistricts(selectEl, state, placeholder = 'Select district…') {
  if (!state) {
    selectEl.innerHTML = '<option value="">Select state first…</option>';
    selectEl.disabled = true;
    return;
  }
  const all = await loadDistricts();
  const list = all[state] || [];
  fillSelect(selectEl, [...list, 'Other / not listed'], placeholder);
  selectEl.disabled = false;
}

function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function typeLabel(key) {
  return (META && META.complaintTypes[key]) || key;
}

function fmtDate(iso) {
  if (!iso) return '';
  const d = new Date(iso.replace(' ', 'T') + (iso.includes('Z') ? '' : 'Z'));
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

function fillSelect(el, values, placeholder, useEntries = false) {
  let html = `<option value="">${placeholder}</option>`;
  if (useEntries) {
    for (const [k, v] of Object.entries(values)) html += `<option value="${escapeHtml(k)}">${escapeHtml(v)}</option>`;
  } else {
    for (const v of values) html += `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`;
  }
  el.innerHTML = html;
}

function renderHeader(active) {
  document.body.insertAdjacentHTML('afterbegin', `
    <header class="site">
      <div class="site-inner">
        <a class="brand" href="/">
          <span class="pump-icon">⛽</span>
          <span>E20 Fuel Watch<small>Citizen Reports · India</small></span>
        </a>
        <a class="header-cta" href="/submit.html">+ Report Issue</a>
        <nav class="main">
          <a href="/" class="${active === 'home' ? 'active' : ''}">Allegations</a>
          <a href="/pumps.html" class="${active === 'pumps' ? 'active' : ''}">Pumps &amp; Map</a>
          <a href="/submit.html" class="${active === 'submit' ? 'active' : ''}">Report an Issue</a>
        </nav>
      </div>
    </header>`);

  document.body.insertAdjacentHTML('beforeend', `
    <footer class="site">
      <div class="inner">
        <p><strong>Disclaimer:</strong> E20 Fuel Watch India is a citizen-run grievance collation platform and an
        intermediary under Section 79 of the IT Act, 2000. Every report on this site is an <strong>unverified allegation
        submitted by a member of the public</strong>, who is solely responsible for its content — it is not a finding of
        fact and does not establish that any petrol pump or oil company has engaged in adulteration or any other
        wrongdoing. The platform and its creator make no accusation against any pump, dealer, or company. Reports have
        not been tested in a laboratory or confirmed by any authority and are collated in good faith, in the public
        interest, for investigation by the competent authorities. For official complaints, contact the oil company's
        customer care, the Legal Metrology Department, or the Consumer Helpline (1915 / consumerhelpline.gov.in).
        Affected businesses may seek review or removal of any report — see
        <a href="/disclaimer.html">Disclaimer &amp; Terms</a>.</p>
        <p style="margin-top:10px;"><a href="/disclaimer.html"><strong>Disclaimer &amp; Terms of Use</strong></a> ·
        <a href="/disclaimer.html">Dispute / request takedown of a report</a></p>
      </div>
    </footer>`);
}
