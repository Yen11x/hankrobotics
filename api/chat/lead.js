// Captures a visitor's name + email before they can chat with the AI assistant.
// Stored in the chat_leads table (shown under "Chat Leads" in the admin dashboard)
// and forwarded to the lead webhook / WhatsApp bridge like a contact form lead.
const { query } = require('../lib/db');
const { sendError, sendSuccess } = require('../lib/errorHandler');
const { postLeadWebhook } = require('../lib/leadWebhook');
const { validateLead, ensureChatLeadsTable } = require('../lib/chatLead');

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
  res.setHeader('Access-Control-Allow-Headers', 'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version');

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method !== 'POST') {
    return sendError(res, 405, 'Method not allowed');
  }

  try {
    const { name, email, page_url } = req.body || {};
    const lead = validateLead({ name, email });
    if (!lead) {
      return sendError(res, 400, 'Please enter your name and a valid email address');
    }

    const pageUrl = typeof page_url === 'string' ? page_url.slice(0, 500) : null;
    const message = 'Started a chat with the Hank AI assistant';

    let row = null;
    try {
      await ensureChatLeadsTable(query);
      const { rows } = await query(
        `INSERT INTO chat_leads (name, email, page_url) VALUES ($1, $2, $3) RETURNING id`,
        [lead.name, lead.email, pageUrl]
      );
      row = rows[0];
    } catch (dbErr) {
      // Don't block the visitor from chatting if the DB is briefly unavailable.
      console.error('chat lead: DB insert failed (continuing):', dbErr.message);
    }

    try {
      await Promise.race([
        postLeadWebhook({ name: lead.name, email: lead.email, message, page_url: pageUrl }),
        new Promise((_, reject) => setTimeout(() => reject(new Error('lead_webhook_timeout')), 8000)),
      ]);
    } catch (waErr) {
      console.error('chat lead: webhook failed (lead still saved):', waErr.message);
    }

    return sendSuccess(res, { ok: true, id: row ? row.id : null }, 201);
  } catch (error) {
    console.error('Error saving chat lead:', error);
    return sendError(res, 500, 'Failed to save your details');
  }
};
