const { query } = require('../lib/db');
const { sendError, sendSuccess } = require('../lib/errorHandler');
const { requireAdmin } = require('../lib/auth');

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, X-Admin-Uuid, X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version');

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method !== 'DELETE') {
    return sendError(res, 405, 'Method not allowed');
  }

  if (!(await requireAdmin(req, res))) return;

  try {
    const { id } = req.body;

    if (!id) {
      return sendError(res, 400, 'Blog ID is required');
    }

    await query('DELETE FROM news WHERE id = $1', [id]);

    return sendSuccess(res, { message: 'Blog post deleted' });
  } catch (error) {
    console.error('Error deleting blog post:', error);
    return sendError(res, 500, error.message || 'Failed to delete blog post');
  }
};
