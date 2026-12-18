/**
 * MongoDB + Analytics
 *
 * Privacy approach: no raw IP addresses are stored. Visitors are identified
 * by an anonymous random ID the browser generates (not tied to a person),
 * and country is only recorded if a hosting proxy already supplies it via
 * a header (Cloudflare / Vercel). Device is parsed from the User-Agent.
 *
 * If MONGODB_URI is not set, everything here becomes a no-op and scans
 * still work — analytics are simply unavailable.
 */

const { MongoClient } = require('mongodb');
const UAParser = require('ua-parser-js');

let client = null;
let db = null;
let lastFailAt = 0;

async function getDb() {
  if (db) return db;
  const uri = process.env.MONGODB_URI;
  if (!uri) return null;
  // After a failed attempt, wait a minute before retrying so a down database never slows every request.
  if (Date.now() - lastFailAt < 60000) return null;
  try {
    client = new MongoClient(uri, { serverSelectionTimeoutMS: 4000 });
    await client.connect();
    db = client.db(process.env.MONGODB_DB || 'softinza_health');
    return db;
  } catch (e) {
    console.log(`[db] MongoDB connection failed: ${e.message} — falling back to file storage`);
    lastFailAt = Date.now();
    client = null;
    db = null;
    return null;
  }
}

function parseDevice(userAgent) {
  const ua = new UAParser(userAgent || '');
  const type = ua.getDevice().type || 'desktop';
  return { type, os: ua.getOS().name || null, browser: ua.getBrowser().name || null };
}

function countryFromHeaders(headers) {
  return headers['cf-ipcountry'] || headers['x-vercel-ip-country'] || null;
}

async function saveScan(scan) {
  const database = await getDb();
  if (!database) return null;
  const result = await database.collection('scans').insertOne({ ...scan, createdAt: new Date() });
  return result.insertedId;
}

async function trackEvent({ type, visitorId, headers, meta = {} }) {
  const database = await getDb();
  if (!database) return false;
  await database.collection('events').insertOne({
    type, // "scan" | "category_view" | "cta_click" | "page_view"
    visitorId: visitorId || null,
    device: parseDevice(headers['user-agent']),
    country: countryFromHeaders(headers),
    source: meta.source || null,
    meta,
    createdAt: new Date(),
  });
  return true;
}

async function getStats() {
  const database = await getDb();
  if (!database) return { available: false, reason: 'MONGODB_URI not configured' };

  const now = new Date();
  const daysAgo = (n) => new Date(now.getTime() - n * 86400000);
  const events = database.collection('events');
  const scans = database.collection('scans');

  const [totalScans, dailyScans, weeklyScans, monthlyScans] = await Promise.all([
    scans.countDocuments(),
    scans.countDocuments({ createdAt: { $gte: daysAgo(1) } }),
    scans.countDocuments({ createdAt: { $gte: daysAgo(7) } }),
    scans.countDocuments({ createdAt: { $gte: daysAgo(30) } }),
  ]);

  const visitorAgg = await events.aggregate([
    { $match: { visitorId: { $ne: null } } },
    { $group: { _id: '$visitorId', events: { $sum: 1 }, days: { $addToSet: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } } } } },
  ]).toArray();

  const uniqueUsers = visitorAgg.length;
  const returningUsers = visitorAgg.filter((v) => v.days.length > 1).length;

  const groupCount = async (field, match = {}) =>
    events.aggregate([
      { $match: { ...match, [field]: { $ne: null } } },
      { $group: { _id: `$${field}`, count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 10 },
    ]).toArray();

  const [byCountry, byDevice, bySource, popularCategories] = await Promise.all([
    groupCount('country'),
    groupCount('device.type'),
    groupCount('source'),
    events.aggregate([
      { $match: { type: 'category_view' } },
      { $group: { _id: '$meta.category', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]).toArray(),
  ]);

  return {
    available: true,
    totalScans, dailyScans, weeklyScans, monthlyScans,
    uniqueUsers, returningUsers,
    byCountry, byDevice, bySource, popularCategories,
  };
}

module.exports = { saveScan, trackEvent, getStats, getDb };
