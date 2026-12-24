// Persistence for the Figma -> website sync: one row per Figma frame that maps
// to a website page. Status: pending (needs a build) | building | built |
// attention (agent asked a question / made no change) | failed | skipped
// (recorded at first scan, not built; built once the design changes or an
// admin queues it).
const { query } = require('./db');

const DDL = [
  `CREATE TABLE IF NOT EXISTS figma_pages (
     id            BIGSERIAL PRIMARY KEY,
     file_key      TEXT NOT NULL,
     node_id       TEXT NOT NULL,
     name          TEXT NOT NULL,
     canvas        TEXT,
     path          TEXT,
     content_hash  TEXT,
     built_hash    TEXT,
     status        TEXT NOT NULL DEFAULT 'pending',
     thread_id     BIGINT,
     attempts      INTEGER NOT NULL DEFAULT 0,
     last_error    TEXT,
     created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
     updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
     UNIQUE (file_key, node_id)
   )`,
  `CREATE INDEX IF NOT EXISTS idx_figma_pages_status ON figma_pages (file_key, status)`,
];

let ready = null;
function ensureSchema() {
  if (!ready) {
    ready = (async () => { for (const sql of DDL) await query(sql); })()
      .catch((err) => { ready = null; throw err; });
  }
  return ready;
}

async function listPages(fileKey) {
  const { rows } = await query(
    `SELECT * FROM figma_pages WHERE ($1::text IS NULL OR file_key = $1) ORDER BY updated_at DESC LIMIT 500`,
    [fileKey || null]
  );
  return rows;
}

async function getPage(id) {
  const { rows } = await query(`SELECT * FROM figma_pages WHERE id = $1`, [id]);
  return rows[0] || null;
}

async function getByNode(fileKey, nodeId) {
  const { rows } = await query(`SELECT * FROM figma_pages WHERE file_key = $1 AND node_id = $2`, [fileKey, nodeId]);
  return rows[0] || null;
}

async function countByFile(fileKey) {
  const { rows } = await query(`SELECT count(*)::int AS n FROM figma_pages WHERE file_key = $1`, [fileKey]);
  return rows[0].n;
}

// Insert a frame seen for the first time.
async function insertFrame(fileKey, frame, hash, status) {
  const { rows } = await query(
    `INSERT INTO figma_pages (file_key, node_id, name, canvas, path, content_hash, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (file_key, node_id) DO NOTHING RETURNING *`,
    [fileKey, frame.id, frame.name, frame.canvas || null, frame.path || null, hash, status]
  );
  return rows[0] || null;
}

// A known frame changed in Figma: refresh its metadata and, when the design
// content changed (queue = true), put it back in the build queue. A build in
// progress is left alone; it compares hashes when it finishes and requeues.
async function markChanged(id, frame, hash, queue) {
  const { rows } = await query(
    `UPDATE figma_pages
        SET name = $2, canvas = $3, path = $4, content_hash = $5,
            status = CASE WHEN $6::boolean AND status <> 'building' AND path IS NOT NULL THEN 'pending' ELSE status END,
            attempts = CASE WHEN $6::boolean AND status <> 'building' THEN 0 ELSE attempts END,
            last_error = CASE WHEN $6::boolean AND status <> 'building' THEN NULL ELSE last_error END,
            updated_at = now()
      WHERE id = $1 RETURNING *`,
    [id, frame.name, frame.canvas || null, frame.path || null, hash, !!queue]
  );
  return rows[0];
}

async function requeue(id) {
  const { rows } = await query(
    `UPDATE figma_pages SET status = 'pending', attempts = 0, last_error = NULL, updated_at = now()
      WHERE id = $1 AND status <> 'building' RETURNING *`,
    [id]
  );
  return rows[0] || null;
}

// Builds that died (process killed) are retried; after 3 attempts they fail.
async function resetStale(minutes = 45) {
  await query(
    `UPDATE figma_pages
        SET status = CASE WHEN attempts >= 3 THEN 'failed' ELSE 'pending' END,
            last_error = CASE WHEN attempts >= 3 THEN 'build did not finish after 3 attempts' ELSE last_error END,
            updated_at = now()
      WHERE status = 'building' AND updated_at < now() - ($1 || ' minutes')::interval`,
    [String(minutes)]
  );
}

// Atomically claim the next pending frame for this process.
async function claimNext(fileKey) {
  const { rows } = await query(
    `UPDATE figma_pages SET status = 'building', attempts = attempts + 1, updated_at = now()
      WHERE id = (SELECT id FROM figma_pages
                   WHERE file_key = $1 AND status = 'pending' AND path IS NOT NULL
                   ORDER BY updated_at ASC LIMIT 1 FOR UPDATE SKIP LOCKED)
      RETURNING *`,
    [fileKey]
  );
  return rows[0] || null;
}

async function countPending(fileKey) {
  const { rows } = await query(`SELECT count(*)::int AS n FROM figma_pages WHERE file_key = $1 AND status = 'pending' AND path IS NOT NULL`, [fileKey]);
  return rows[0].n;
}

async function finish(id, { status, threadId, builtHash, error }) {
  const { rows } = await query(
    `UPDATE figma_pages
        SET status = CASE WHEN content_hash <> $4 AND $2 IN ('built','attention') THEN 'pending' ELSE $2 END,
            thread_id = COALESCE($3, thread_id),
            built_hash = CASE WHEN $2 = 'built' THEN $4 ELSE built_hash END,
            last_error = $5, updated_at = now()
      WHERE id = $1 RETURNING *`,
    [id, status, threadId || null, builtHash || null, error || null]
  );
  return rows[0];
}

module.exports = { ensureSchema, listPages, getPage, getByNode, countByFile, insertFrame, markChanged, requeue, resetStale, claimNext, countPending, finish };
