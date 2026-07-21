const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const { ObjectId } = require('mongodb');

const { connect } = require('./db');
const { COMPANIES, COMPLAINT_TYPES, FUEL_TYPES, STATES, OBSERVATIONS, VEHICLE_TYPES, MILEAGE_DROPS } = require('./constants');
const DISTRICTS = require('./districts.json'); // { "State Name": ["District", ...] }

const app = express();
const PORT = process.env.PORT || 3006;

let complaints; // Mongo collection, set at startup

const UPLOAD_DIR = path.join(__dirname, 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// ---------- security hardening ----------
// Security headers incl. a Content-Security-Policy that only allows our own
// code plus the CDNs we actually use (Leaflet, Google Fonts, OSM tiles).
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", 'https://unpkg.com'],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://unpkg.com', 'https://fonts.googleapis.com'],
      imgSrc: ["'self'", 'data:', 'blob:', 'https://tile.openstreetmap.org', 'https://*.tile.openstreetmap.org', 'https://unpkg.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com'],
      connectSrc: ["'self'"],
      objectSrc: ["'none'"],
      frameAncestors: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
    },
  },
  crossOriginEmbedderPolicy: false, // would block OSM tiles / fonts
}));

// Global API rate limit (per IP)
app.use('/api', rateLimit({ windowMs: 15 * 60 * 1000, max: 300, standardHeaders: true, legacyHeaders: false }));

// Neutralise NoSQL-injection via query params: every value must be a plain
// string (?state[$gt]= style payloads arrive as objects/arrays and are dropped)
app.use('/api', (req, res, next) => {
  for (const k of Object.keys(req.query)) {
    if (Array.isArray(req.query[k])) req.query[k] = req.query[k][0];
    if (typeof req.query[k] !== 'string') delete req.query[k];
  }
  next();
});

app.use(express.json({ limit: '50kb' }));
app.use(express.static(path.join(__dirname, 'public')));
// Uploaded files are served sandboxed: even if a malicious file sneaks in,
// the browser will not execute scripts/plugins from it.
app.use('/uploads', express.static(UPLOAD_DIR, {
  setHeaders: (res) => {
    res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'");
    res.setHeader('X-Content-Type-Options', 'nosniff');
  },
}));

// ---------- upload handling ----------
const ALLOWED_MIME = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/heic': '.heic',
  'application/pdf': '.pdf',
};

const storage = multer.diskStorage({
  destination: UPLOAD_DIR,
  filename: (req, file, cb) => {
    const ext = ALLOWED_MIME[file.mimetype] || '.bin';
    cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 8 * 1024 * 1024, files: 3 },
  fileFilter: (req, file, cb) => {
    if (ALLOWED_MIME[file.mimetype]) cb(null, true);
    else cb(new Error('Only JPG, PNG, WEBP, HEIC images or PDF files are allowed'));
  },
});

// ---------- simple per-IP rate limit for submissions ----------
const submissionLog = new Map(); // ip -> [timestamps]
function rateLimited(ip) {
  const now = Date.now();
  const windowMs = 60 * 60 * 1000;
  const hits = (submissionLog.get(ip) || []).filter((t) => now - t < windowMs);
  if (hits.length >= 10) return true;
  hits.push(now);
  submissionLog.set(ip, hits);
  return false;
}

// Verify uploaded files really are what they claim (magic bytes), not just
// a client-supplied MIME type. Returns true if the file content matches.
function fileSignatureValid(filePath, mimetype) {
  let fd;
  try {
    fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(12);
    fs.readSync(fd, buf, 0, 12, 0);
    switch (mimetype) {
      case 'image/jpeg': return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
      case 'image/png': return buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
      case 'image/webp': return buf.slice(0, 4).toString() === 'RIFF' && buf.slice(8, 12).toString() === 'WEBP';
      case 'image/heic': return buf.slice(4, 8).toString() === 'ftyp';
      case 'application/pdf': return buf.slice(0, 4).toString() === '%PDF';
      default: return false;
    }
  } catch {
    return false;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

function deleteFiles(files) {
  for (const f of files || []) {
    try { fs.unlinkSync(f.path); } catch { /* already gone */ }
  }
}

// One corroboration per complaint per IP per day
const corroborateLog = new Map(); // "ip:id" -> timestamp
function alreadyCorroborated(ip, id) {
  const now = Date.now();
  if (corroborateLog.size > 50000) {
    for (const [k, t] of corroborateLog) if (now - t > 86400000) corroborateLog.delete(k);
  }
  const key = `${ip}:${id}`;
  if (corroborateLog.has(key) && now - corroborateLog.get(key) < 86400000) return true;
  corroborateLog.set(key, now);
  return false;
}

// ---------- helpers ----------
function parseId(id) {
  try { return new ObjectId(id); } catch { return null; }
}

function escapeRegex(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Public view of a complaint doc (reporter contact details are never exposed)
function publicComplaint(doc) {
  const { _id, reporter_contact, reporter_name, photos, ...rest } = doc;
  return {
    id: String(_id),
    ...rest,
    reporter: reporter_name || 'Anonymous',
    photo_count: (photos || []).length,
  };
}

// ---------- API ----------
app.get('/api/meta', (req, res) => {
  res.json({
    companies: COMPANIES,
    complaintTypes: COMPLAINT_TYPES,
    fuelTypes: FUEL_TYPES,
    states: STATES,
    observations: OBSERVATIONS,
    vehicleTypes: VEHICLE_TYPES,
    mileageDrops: MILEAGE_DROPS,
  });
});

// State -> districts mapping (bundled dataset; no external API dependency)
app.get('/api/districts', (req, res) => {
  if (req.query.state) return res.json({ districts: DISTRICTS[req.query.state] || [] });
  res.json(DISTRICTS);
});

app.post('/api/complaints', (req, res) => {
  upload.array('photos', 3)(req, res, async (err) => {
    if (err) {
      const msg = err.code === 'LIMIT_FILE_COUNT' ? 'You can upload a maximum of 3 files' : err.message;
      return res.status(400).json({ error: msg });
    }

    if (rateLimited(req.ip)) {
      deleteFiles(req.files);
      return res.status(429).json({ error: 'Too many submissions from this device. Please try again later.' });
    }

    for (const f of req.files || []) {
      if (!fileSignatureValid(f.path, f.mimetype)) {
        deleteFiles(req.files);
        return res.status(400).json({ error: 'One of the uploaded files is not a valid image or PDF' });
      }
    }

    const b = req.body;
    // Minimal requirements: who is reporting, proof photo, and which pump
    const fail = (code, error) => {
      deleteFiles(req.files); // never keep orphaned uploads from rejected submissions
      return res.status(code).json({ error });
    };

    const required = ['reporter_name', 'pump_name', 'state', 'district'];
    for (const f of required) {
      if (!b[f] || typeof b[f] !== 'string' || !b[f].trim()) {
        return fail(400, `Missing required field: ${f.replace('_', ' ')}`);
      }
    }
    if (!req.files || !req.files.length) {
      return fail(400, 'At least one proof photo is required');
    }
    if (!STATES.includes(b.state)) return fail(400, 'Invalid state');
    if (b.consent !== 'true') {
      return fail(400, 'You must confirm the declaration before submitting');
    }

    const num = (v) => {
      const n = parseFloat(v);
      return Number.isFinite(n) ? n : null;
    };
    const trim = (v, max = 300) => (v ? String(v).trim().slice(0, max) : null);

    const doc = {
      pump_name: trim(b.pump_name, 150),
      company: COMPANIES.includes(b.company) ? b.company : 'Other',
      area: trim(b.area, 200),
      landmark: trim(b.landmark, 200),
      city: trim(b.city, 100),
      district: trim(b.district, 100),
      state: b.state,
      pincode: trim(b.pincode, 10),
      lat: num(b.lat),
      lng: num(b.lng),
      complaint_type: COMPLAINT_TYPES[b.complaint_type] ? b.complaint_type : 'other',
      fuel_type: FUEL_TYPES.includes(b.fuel_type) ? b.fuel_type : null,
      observation: OBSERVATIONS.includes(b.observation) ? b.observation : null,
      vehicle_type: VEHICLE_TYPES.includes(b.vehicle_type) ? b.vehicle_type : null,
      mileage_drop: MILEAGE_DROPS.includes(b.mileage_drop) ? b.mileage_drop : null,
      description: b.description ? String(b.description).trim().slice(0, 5000) : null,
      has_sample: b.has_sample === 'true',
      reporter_name: trim(b.reporter_name, 100),
      reporter_contact: trim(b.reporter_contact, 100),
      photos: (req.files || []).map((f) => ({
        filename: f.filename,
        original_name: f.originalname.slice(0, 200),
      })),
      corroborations: 0,
      created_at: new Date(),
    };

    const result = await complaints.insertOne(doc);
    res.status(201).json({ id: String(result.insertedId) });
  });
});

app.get('/api/complaints', async (req, res) => {
  const { state, district, city, company, type, q } = req.query;
  const page = Math.max(1, parseInt(req.query.page) || 1);
  const perPage = Math.min(50, parseInt(req.query.per_page) || 20);

  const filter = {};
  if (state) filter.state = state;
  if (district) filter.district = new RegExp(`^${escapeRegex(district)}$`, 'i');
  if (city) filter.city = new RegExp(`^${escapeRegex(city)}$`, 'i');
  if (company) filter.company = company;
  if (type) filter.complaint_type = type;
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = ['pump_name', 'area', 'landmark', 'city', 'district', 'description'].map((f) => ({ [f]: rx }));
  }

  const total = await complaints.countDocuments(filter);
  const rows = await complaints.find(filter)
    .sort({ created_at: -1, _id: -1 })
    .skip((page - 1) * perPage)
    .limit(perPage)
    .toArray();

  res.json({ total, page, per_page: perPage, items: rows.map(publicComplaint) });
});

app.get('/api/complaints/:id', async (req, res) => {
  const _id = parseId(req.params.id);
  const doc = _id && await complaints.findOne({ _id });
  if (!doc) return res.status(404).json({ error: 'Complaint not found' });
  res.json({ ...publicComplaint(doc), photos: doc.photos || [] });
});

app.post('/api/complaints/:id/corroborate', async (req, res) => {
  const _id = parseId(req.params.id);
  if (_id && alreadyCorroborated(req.ip, req.params.id)) {
    const existing = await complaints.findOne({ _id });
    if (!existing) return res.status(404).json({ error: 'Complaint not found' });
    return res.json({ corroborations: existing.corroborations });
  }
  const doc = _id && await complaints.findOneAndUpdate(
    { _id },
    { $inc: { corroborations: 1 } },
    { returnDocument: 'after' }
  );
  if (!doc) return res.status(404).json({ error: 'Complaint not found' });
  res.json({ corroborations: doc.corroborations });
});

// Aggregated view: pumps ranked by number of allegations
app.get('/api/pumps', async (req, res) => {
  const { state, company } = req.query;
  const match = {};
  if (state) match.state = state;
  if (company) match.company = company;

  const items = await complaints.aggregate([
    { $match: match },
    {
      $group: {
        _id: {
          pump: { $toLower: '$pump_name' },
          company: '$company',
          loc: { $toLower: { $ifNull: ['$district', { $ifNull: ['$city', ''] }] } },
          state: '$state',
        },
        pump_name: { $first: '$pump_name' },
        company: { $first: '$company' },
        city: { $first: '$city' },
        district: { $first: '$district' },
        state: { $first: '$state' },
        report_count: { $sum: 1 },
        corroborations: { $sum: '$corroborations' },
        latest_report: { $max: '$created_at' },
        lat: { $avg: '$lat' },
        lng: { $avg: '$lng' },
        adulteration_allegations: { $sum: { $cond: [{ $eq: ['$complaint_type', 'suspected_adulteration'] }, 1, 0] } },
        mileage_reports: { $sum: { $cond: [{ $eq: ['$complaint_type', 'mileage_drop'] }, 1, 0] } },
      },
    },
    { $sort: { report_count: -1, latest_report: -1 } },
    { $limit: 200 },
    { $project: { _id: 0 } },
  ]).toArray();

  res.json({ items });
});

app.get('/api/stats', async (req, res) => {
  const [total, last30, pumpsAgg, byCompany, byState, byType] = await Promise.all([
    complaints.countDocuments(),
    complaints.countDocuments({ created_at: { $gte: new Date(Date.now() - 30 * 24 * 3600 * 1000) } }),
    complaints.aggregate([
      { $group: { _id: {
        pump: { $toLower: '$pump_name' },
        company: '$company',
        loc: { $toLower: { $ifNull: ['$district', { $ifNull: ['$city', ''] }] } },
        state: '$state',
      } } },
      { $count: 'c' },
    ]).toArray(),
    complaints.aggregate([{ $group: { _id: '$company', c: { $sum: 1 } } }, { $sort: { c: -1 } }]).toArray(),
    complaints.aggregate([{ $group: { _id: '$state', c: { $sum: 1 } } }, { $sort: { c: -1 } }, { $limit: 10 }]).toArray(),
    complaints.aggregate([{ $group: { _id: '$complaint_type', c: { $sum: 1 } } }, { $sort: { c: -1 } }]).toArray(),
  ]);

  res.json({
    total,
    last30,
    pumps: pumpsAgg[0]?.c || 0,
    byCompany: byCompany.map((r) => ({ company: r._id, c: r.c })),
    byState: byState.map((r) => ({ state: r._id, c: r.c })),
    byType: byType.map((r) => ({ complaint_type: r._id, c: r.c })),
  });
});

// Map data: all geotagged reports (lightweight fields only)
app.get('/api/map', async (req, res) => {
  const rows = await complaints.find(
    { lat: { $type: 'number' }, lng: { $type: 'number' } },
    { projection: { pump_name: 1, company: 1, city: 1, district: 1, state: 1, complaint_type: 1, lat: 1, lng: 1, created_at: 1 } }
  ).sort({ created_at: -1 }).limit(2000).toArray();

  res.json({ items: rows.map((r) => ({ ...r, id: String(r._id), _id: undefined })) });
});

// Surface async route errors as JSON instead of crashing
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

connect()
  .then((db) => {
    complaints = db.collection('complaints');
    app.listen(PORT, () => {
      console.log(`E20 Fuel Watch running at http://localhost:${PORT} (MongoDB: ${process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017'})`);
    });
  })
  .catch((err) => {
    console.error('Could not connect to MongoDB:', err.message);
    console.error('Start it with: brew services start mongodb-community  (or set MONGODB_URI)');
    process.exit(1);
  });
