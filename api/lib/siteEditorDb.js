// Persistence for the site editor: threads (one git branch each) and messages.
const { query } = require('./db');

const DDL = [
  `CREATE TABLE IF NOT EXISTS site_editor_threads (
     id            BIGSERIAL PRIMARY KEY,
     title         TEXT NOT NULL DEFAULT 'New request',
     branch        TEXT NOT NULL DEFAULT '',
     status        TEXT NOT NULL DEFAULT 'open',
     base_sha      TEXT,
     head_sha      TEXT,
     approved_sha  TEXT,
     approved_at   TIMESTAMPTZ,
     created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
     updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
   )`,
  `CREATE TABLE IF NOT EXISTS site_editor_messages (
     id          BIGSERIAL PRIMARY KEY,
     thread_id   BIGINT NOT NULL REFERENCES site_editor_threads(id) ON DELETE CASCADE,
     role        TEXT NOT NULL,
     content     TEXT NOT NULL DEFAULT '',
     meta        JSONB NOT NULL DEFAULT '{}'::jsonb,
     created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
   )`,
  `CREATE INDEX IF NOT EXISTS idx_site_editor_messages_thread ON site_editor_messages (thread_id, id)`,
];

let ready = null;
function ensureSchema() {
  if (!ready) {
    ready = (async () => { for (const sql of DDL) await query(sql); })()
      .catch((err) => { ready = null; throw err; });
  }
  return ready;
}

const THREAD_COLS = `t.id, t.title, t.branch, t.status, t.base_sha, t.head_sha, t.approved_sha, t.approved_at, t.created_at, t.updated_at`;

async function listThreads() {
  const { rows } = await query(
    `SELECT ${THREAD_COLS},
            (SELECT max(m.created_at) FROM site_editor_messages m WHERE m.thread_id = t.id) AS last_message_at
       FROM site_editor_threads t
      ORDER BY t.updated_at DESC
      LIMIT 200`
  );
  return rows;
}

async function createThread(title) {
  const { rows } = await query(
    `INSERT INTO site_editor_threads (title) VALUES ($1) RETURNING id`,
    [title && String(title).trim() ? String(title).trim().slice(0, 120) : 'New request']
  );
  const id = rows[0].id;
  await query(`UPDATE site_editor_threads SET branch = $1 WHERE id = $2`, [`edit/${id}`, id]);
  return getThread(id);
}

async function getThread(id) {
  const { rows } = await query(`SELECT ${THREAD_COLS} FROM site_editor_threads t WHERE t.id = $1`, [id]);
  return rows[0] || null;
}

// fields: subset of { title, status, base_sha, head_sha, approved_sha, approved_at }
async function updateThread(id, fields) {
  const allowed = ['title', 'status', 'base_sha', 'head_sha', 'approved_sha', 'approved_at'];
  const sets = [];
  const values = [];
  let i = 1;
  for (const k of allowed) {
    if (fields[k] !== undefined) { sets.push(`${k} = $${i++}`); values.push(fields[k]); }
  }
  sets.push(`updated_at = now()`);
  values.push(id);
  await query(`UPDATE site_editor_threads SET ${sets.join(', ')} WHERE id = $${i}`, values);
  return getThread(id);
}

async function listMessages(threadId, limit = 200) {
  const { rows } = await query(
    `SELECT id, thread_id, role, content, meta, created_at
       FROM site_editor_messages WHERE thread_id = $1 ORDER BY id ASC LIMIT $2`,
    [threadId, limit]
  );
  return rows;
}

async function addMessage(threadId, role, content, meta) {
  const { rows } = await query(
    `INSERT INTO site_editor_messages (thread_id, role, content, meta)
     VALUES ($1, $2, $3, $4::jsonb) RETURNING id, thread_id, role, content, meta, created_at`,
    [threadId, role, content || '', JSON.stringify(meta || {})]
  );
  await query(`UPDATE site_editor_threads SET updated_at = now() WHERE id = $1`, [threadId]);
  return rows[0];
}

module.exports = { ensureSchema, listThreads, createThread, getThread, updateThread, listMessages, addMessage };
