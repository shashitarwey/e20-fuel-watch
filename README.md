# E20 Fuel Watch India

A centralized citizen platform for reporting fuel quality issues at Indian petrol pumps —
suspected adulteration, mileage drops after E20, engine trouble, and short fuelling.
All reports are published as **unverified allegations**, never as established facts.

## Run

```bash
./run.local.sh
# open http://localhost:3006
```

The script installs dependencies on first run, starts MongoDB via Homebrew if it isn't
running, frees the port, and starts the server. Configuration via environment variables:

- `PORT` — server port (default `3006`)
- `MONGODB_URI` — MongoDB connection string (default `mongodb://127.0.0.1:27017`;
  point this at a MongoDB Atlas URI when deploying)
- `MONGODB_DB` — database name (default `e20fuelwatch`)

## Features

- **No login.** Submitting a report requires only: your name, at least one proof photo
  (bill / pump board / fuel sample / meter reading — image or PDF), the pump's name, state and district.
  Everything else (company, city, area/locality, landmark, map pin, mileage figures, description, contact) is optional.
- **State → District dropdowns** backed by a bundled dataset (36 states/UTs, 725 districts) served
  from `/api/districts` — no external API dependency.
- **Browse & filter** all allegations by state, district, company, issue type, or free-text search.
- **Pump ranking** — pumps grouped and ranked by number of reports, with adulteration-allegation
  and mileage-report breakdowns.
- **India map** (Leaflet + OpenStreetMap) of all geotagged reports; map pin picker on the
  submission form with "use my location".
- **"I faced this too"** corroboration counter on every report.
- **Legal safeguards** — every page and report carries an "ALLEGATION — Unverified" badge and
  disclaimer; submitters must accept a truthfulness declaration; reporter phone/email is stored
  but never exposed by the public API.
- **Security hardening:**
  - `helmet` security headers with a strict Content-Security-Policy (only self + Leaflet CDN,
    Google Fonts, OSM tiles); no inline scripts anywhere; clickjacking blocked (`frame-ancestors 'none'`)
  - NoSQL-injection guard: all query params coerced to plain strings before touching MongoDB;
    dropdown values whitelisted server-side; all IDs validated as ObjectIds
  - Uploads validated by **magic bytes** (real file content, not the claimed MIME type),
    limited to 3 files × 8 MB, stored under random names, and served with a sandboxing CSP
    so a malicious file can never execute; rejected submissions have their files deleted
  - Rate limits: 300 API requests / 15 min per IP, 10 submissions / hour per IP,
    1 corroboration per report per IP per day; 50 kb JSON body cap
  - No update/delete endpoints exist — published reports cannot be altered via the API;
    reporter contact details are never exposed by any endpoint

## Stack

- Node.js + Express, MongoDB (native driver) — photos embedded in complaint documents
- Vanilla HTML/CSS/JS frontend, Leaflet for maps
- Uploads stored in `uploads/` (gitignored), data in the `e20fuelwatch` Mongo database

## Structure

```
server.js       Express app + REST API (Mongo queries & aggregations)
db.js           MongoDB connection + indexes
constants.js    Companies, states, complaint & fuel types
districts.json  State -> districts dataset (bundled, 725 districts)
public/
  index.html    Allegations feed (stats, filters, search)
  submit.html   Report form (map picker, photo upload)
  pumps.html    Pump ranking table + India map
  complaint.html Report detail (photos, corroborate button)
```

## API

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/meta` | Companies, states, types for dropdowns |
| GET | `/api/districts` | All districts, or `?state=X` for one state |
| POST | `/api/complaints` | Submit report (multipart, `photos` field) |
| GET | `/api/complaints` | List with `state, city, company, type, q, page` filters |
| GET | `/api/complaints/:id` | Report detail with photos |
| POST | `/api/complaints/:id/corroborate` | "I faced this too" |
| GET | `/api/pumps` | Pumps aggregated & ranked by report count |
| GET | `/api/stats` | Totals, by company/state/type |
| GET | `/api/map` | Geotagged reports for the map |
