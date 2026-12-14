// Shared validation for the AI chat lead gate (name + email).
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function validateLead(input = {}) {
  const name = String(input.name || '').trim().replace(/\s+/g, ' ').slice(0, 120);
  const email = String(input.email || '').trim().toLowerCase().slice(0, 254);
  if (name.length < 2 || !EMAIL_RE.test(email)) return null;
  return { name, email };
}

// Creates the chat_leads table on first use so no manual migration is needed.
// Mirrors the definition in db/schema.sql.
let ensured = null;
function ensureChatLeadsTable(query) {
  if (!ensured) {
    ensured = query(`
      CREATE TABLE IF NOT EXISTS chat_leads (
        id         BIGSERIAL PRIMARY KEY,
        name       TEXT NOT NULL,
        email      TEXT NOT NULL,
        page_url   TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS idx_chat_leads_created_at ON chat_leads (created_at DESC);
    `).catch((err) => { ensured = null; throw err; });
  }
  return ensured;
}

module.exports = { validateLead, ensureChatLeadsTable };
