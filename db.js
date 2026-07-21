const { MongoClient } = require('mongodb');

const URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017';
const DB_NAME = process.env.MONGODB_DB || 'e20fuelwatch';

const client = new MongoClient(URI, { serverSelectionTimeoutMS: 5000 });

async function connect() {
  await client.connect();
  const db = client.db(DB_NAME);
  const complaints = db.collection('complaints');
  await complaints.createIndexes([
    { key: { state: 1 } },
    { key: { district: 1 } },
    { key: { company: 1 } },
    { key: { complaint_type: 1 } },
    { key: { created_at: -1 } },
  ]);
  return db;
}

module.exports = { connect };
