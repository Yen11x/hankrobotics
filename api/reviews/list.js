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

  if (req.method !== 'GET') {
    return sendError(res, 405, 'Method not allowed');
  }

  try {
    const { rows: reviews } = await query('SELECT * FROM reviews ORDER BY created_at DESC');
    return sendSuccess(res, { reviews });
  } catch (error) {
    console.error('Error fetching reviews:', error);
    return sendError(res, 500, 'Failed to fetch reviews');
  }
};
