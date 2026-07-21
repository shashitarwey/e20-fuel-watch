let marker = null;
let map = null;

function setPin(lat, lng) {
  document.querySelector('input[name=lat]').value = lat.toFixed(6);
  document.querySelector('input[name=lng]').value = lng.toFixed(6);
  document.getElementById('latlng-display').textContent = `Pinned: ${lat.toFixed(5)}, ${lng.toFixed(5)}`;
  if (marker) marker.setLatLng([lat, lng]);
  else marker = L.marker([lat, lng]).addTo(map);
}

function initMap() {
  map = L.map('picker-map').setView([22.9734, 78.6569], 5); // centre of India
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap contributors',
  }).addTo(map);
  map.on('click', (e) => setPin(e.latlng.lat, e.latlng.lng));

  document.getElementById('use-location').addEventListener('click', () => {
    if (!navigator.geolocation) return alert('Geolocation is not supported by this browser.');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setPin(pos.coords.latitude, pos.coords.longitude);
        map.setView([pos.coords.latitude, pos.coords.longitude], 15);
      },
      () => alert('Could not get your location. You can tap the map to drop a pin instead.')
    );
  });
}

function showMsg(html, ok = false) {
  document.getElementById('msg').innerHTML = `<div class="${ok ? 'alert-ok' : 'alert-error'}">${html}</div>`;
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

(async function init() {
  renderHeader('submit');
  const meta = await loadMeta();
  fillSelect(document.getElementById('company'), meta.companies, 'Select company…');
  fillSelect(document.getElementById('state'), meta.states, 'Select state…');
  document.getElementById('state').addEventListener('change', (e) => {
    fillDistricts(document.getElementById('district'), e.target.value);
  });
  fillSelect(document.getElementById('complaint_type'), meta.complaintTypes, 'Select issue type…', true);
  fillSelect(document.getElementById('observation'), meta.observations, 'Select what you noticed…');
  fillSelect(document.getElementById('vehicle_type'), meta.vehicleTypes, 'Select vehicle…');
  fillSelect(document.getElementById('mileage_drop'), meta.mileageDrops, 'Select if mileage changed…');
  fillSelect(document.getElementById('fuel_type'), meta.fuelTypes, 'Select fuel…');
  initMap();

  document.getElementById('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target;
    const btn = document.getElementById('submit-btn');

    if (!form.reporter_name.value.trim()) return showMsg('Please enter your name.');
    const files = document.getElementById('photos').files;
    if (!files.length) return showMsg('Please attach at least one proof photo.');
    if (files.length > 3) return showMsg('You can upload a maximum of 3 files. Please remove some.');
    if (!form.pump_name.value.trim()) return showMsg('Please enter the petrol pump name.');
    if (!form.state.value || !form.district.value) return showMsg('Please select the pump\'s state and district.');
    if (!document.getElementById('consent').checked) {
      return showMsg('Please tick the declaration checkbox before submitting.');
    }

    const fd = new FormData();
    for (const el of form.elements) {
      if (!el.name || el.type === 'file' || el.type === 'checkbox') continue;
      fd.append(el.name, el.value);
    }
    fd.append('has_sample', form.has_sample.checked ? 'true' : 'false');
    fd.append('consent', 'true');
    for (const f of document.getElementById('photos').files) fd.append('photos', f);

    btn.disabled = true;
    btn.textContent = 'Submitting…';
    try {
      const res = await fetch('/api/complaints', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Submission failed');
      window.location.href = `/complaint.html?id=${data.id}&submitted=1`;
    } catch (err) {
      showMsg(escapeHtml(err.message));
      btn.disabled = false;
      btn.textContent = 'Submit Report';
    }
  });
})();
