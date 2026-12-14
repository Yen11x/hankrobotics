// GET /api/chat/leads  (admin only) — lists leads captured by the AI chat gate.
const { query } = require('../lib/db');
const { sendError, sendSuccess } = require('../lib/errorHandler');
const { requireAdmin } = require('../lib/auth');
const { ensureChatLeadsTable } = require('../lib/chatLead');

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, X-Admin-Uuid, X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version');

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method !== 'GET') {
    return sendError(res, 405, 'Method not allowed');
  }

  if (!(await requireAdmin(req, res))) return;

  try {
    await ensureChatLeadsTable(query);
    const { rows } = await query('SELECT id, name, email, page_url, created_at FROM chat_leads ORDER BY created_at DESC');
    return sendSuccess(res, { leads: rows });
  } catch (error) {
    console.error('Error fetching chat leads:', error);
    return sendError(res, 500, 'Failed to fetch chat leads');
  }
};
