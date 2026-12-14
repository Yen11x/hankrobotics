const { query } = require('../lib/db');
const { sendError, sendSuccess } = require('../lib/errorHandler');
const { requireAdmin } = require('../lib/auth');

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, X-Admin-Uuid, X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version');
  res.setHeader('Content-Type', 'application/json');

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method !== 'POST') {
    return sendError(res, 405, 'Method not allowed');
  }

  if (!(await requireAdmin(req, res))) return;

  const { name, role, text, rating, google_url, avatar_url } = req.body;

  if (!name || !text || !rating) {
    return sendError(res, 400, 'Missing required fields: name, text, rating');
  }

  try {
    const { rows } = await query(
      `INSERT INTO reviews (name, role, text, rating, google_url, avatar_url, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [name, role || null, text, parseInt(rating) || null, google_url || null, avatar_url || null, new Date().toISOString()]
    );

    return sendSuccess(res, { review: rows[0] });
  } catch (error) {
    console.error('Error creating review:', error);
    return sendError(res, 500, 'Failed to create review');
  }
};
