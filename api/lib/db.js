const { Pool } = require('pg');

let pool = null;

// Lazily create a single pooled connection to the DigitalOcean Managed Postgres
// database. Reused across warm serverless invocations.
//
// Env:
//   DATABASE_URL   Postgres connection string. On Vercel/serverless, use the
//                  DigitalOcean *connection pool* (PgBouncer) URI, not the raw
//                  database URI, to avoid exhausting connections.
//   DATABASE_CA    (optional) DigitalOcean CA certificate PEM for strict TLS.
//   DATABASE_SSL   Set to "disable" only for a local, non-TLS Postgres.
//   PGPOOL_MAX     (optional) max clients in this pool (default 3).
function getPool() {
  if (pool) return pool;

  const rawUrl = process.env.DATABASE_URL;
  if (!rawUrl) {
    throw new Error('DATABASE_URL environment variable is not set');
  }

  // Strip `sslmode` from the URL so the explicit `ssl` config below is authoritative.
  // Otherwise node-postgres enables CA verification and rejects DigitalOcean's private
  // CA with "self-signed certificate in certificate chain".
  let connectionString = rawUrl;
  try {
    const u = new URL(rawUrl);
    u.searchParams.delete('sslmode');
    connectionString = u.toString();
  } catch (_) { /* keep rawUrl if it can't be parsed */ }

  let ssl;
  if (process.env.DATABASE_SSL === 'disable') {
    ssl = false;
  } else if (process.env.DATABASE_CA) {
    ssl = { ca: process.env.DATABASE_CA, rejectUnauthorized: true };
  } else {
    // DigitalOcean Managed Postgres uses a private CA; connections are encrypted
    // but the CA isn't in the default trust store. Provide DATABASE_CA above for
    // strict verification; otherwise encrypt without CA verification.
    ssl = { rejectUnauthorized: false };
  }

  pool = new Pool({
    connectionString,
    ssl,
    max: Number(process.env.PGPOOL_MAX || 3),
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 10000,
  });

  pool.on('error', (err) => console.error('Postgres pool error:', err.message));
  return pool;
}

// Run a parameterized query. Returns the pg result ({ rows, rowCount }).
function query(text, params) {
  return getPool().query(text, params);
}

module.exports = { getPool, query };
