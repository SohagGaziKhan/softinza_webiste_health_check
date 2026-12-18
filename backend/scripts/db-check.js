/**
 * Checks your MongoDB connection and tells you in plain words what is wrong.
 * Run:  npm run db:check      (reads backend/.env automatically)
 */
require('../engine/loadEnv').loadEnv();
const { MongoClient } = require('mongodb');

const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB || 'softinza_health';
const line = (ok, text) => console.log(`${ok ? '✅' : '❌'} ${text}`);

function explain(e) {
  const m = String(e.message || e);
  if (/bad auth|Authentication failed|auth/i.test(m)) return 'Wrong username or password in MONGODB_URI. In Atlas: Database Access → check the user, or reset its password. If the password has special characters (@ : / ?) it must be URL-encoded.';
  if (/ENOTFOUND|querySrv|ECONNREFUSED.*27017|getaddrinfo/i.test(m)) return 'The address could not be reached. Check the connection string for typos, and check your internet. If you use a "mongodb+srv://" address and your network blocks DNS SRV lookups, use the non-SRV (standard) connection string from Atlas.';
  if (/ServerSelection|timed out|Server selection/i.test(m)) return 'Could not reach the database in time. Most common cause: your IP address is not allowed. In Atlas: Network Access → Add IP Address → "Add Current IP Address" (or allow 0.0.0.0/0 only while testing).';
  if (/ECONNREFUSED/i.test(m)) return 'Nothing is listening at that address. For a local MongoDB, start it first (Mac: brew services start mongodb-community). Otherwise check the host and port in MONGODB_URI.';
  if (/Invalid scheme|Invalid connection string/i.test(m)) return 'MONGODB_URI is not a valid connection string. It must start with mongodb:// or mongodb+srv://';
  return 'Unknown problem. Copy the message above and send it to your developer or to Claude.';
}

(async () => {
  console.log('\nSoftInza MongoDB check\n----------------------');
  if (!uri) {
    line(false, 'MONGODB_URI is empty. Open backend/.env and paste your connection string (see MONGODB_SETUP.md).');
    console.log('\nNote: the tool still works without MongoDB. It then stores history, leads and monitors in backend/data/ files.');
    process.exit(1);
  }
  const masked = uri.replace(/\/\/([^:]+):([^@]+)@/, '//$1:****@');
  console.log(`Connection string: ${masked}`);
  console.log(`Database name:     ${dbName}\n`);
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 8000 });
  try {
    await client.connect();
    await client.db('admin').command({ ping: 1 });
    line(true, 'Connected to MongoDB.');
    const db = client.db(dbName);
    const col = db.collection('_softinza_check');
    const id = `check-${Date.now()}`;
    await col.insertOne({ _id: id, at: new Date() });
    const back = await col.findOne({ _id: id });
    line(!!back, 'Can write and read data.');
    await col.deleteOne({ _id: id });
    line(true, 'Can delete data.');
    // create the indexes the tool uses
    const { store } = require('../engine/store');
    const backend = await store.init();
    line(backend === 'mongodb', `The tool will store history, leads and monitors in: ${backend}`);
    const names = (await db.listCollections().toArray()).map((c) => c.name).filter((n) => !n.startsWith('_softinza'));
    console.log(`\nCollections now in "${dbName}": ${names.join(', ') || '(none yet — they appear after the first scan)'}`);
    console.log('\nAll good. Start the server with: npm start\n');
    await client.close();
    process.exit(0);
  } catch (e) {
    line(false, `Could not use MongoDB: ${String(e.message).split('\n')[0]}`);
    console.log(`\nWhat to do: ${explain(e)}\n`);
    await client.close().catch(() => {});
    process.exit(1);
  }
})();
