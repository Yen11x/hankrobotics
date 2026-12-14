const { query } = require('../lib/db');
const { sendError, sendSuccess } = require('../lib/errorHandler');

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
  res.setHeader('Access-Control-Allow-Headers', 'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version');
  res.setHeader('Content-Type', 'application/json');

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method !== 'POST') {
    return sendError(res, 405, 'Method not allowed');
  }

  try {
    const { uuid } = req.body;

    if (!uuid || typeof uuid !== 'string') {
      return sendError(res, 400, 'UUID is required');
    }

    const { rows } = await query(
      'SELECT uuid FROM admin_uuids WHERE lower(uuid) = lower($1) AND is_active = true LIMIT 1',
      [uuid]
    );

    if (rows.length === 0) {
      return sendSuccess(res, { valid: false });
    }

    return sendSuccess(res, { valid: true, uuid: rows[0].uuid });
  } catch (error) {
    console.error('UUID validation error:', error.message || error);
    return sendError(res, 500, 'Internal server error');
  }
};
