const { query } = require('../lib/db');
const { sendError, sendSuccess } = require('../lib/errorHandler');
const { requireAdmin } = require('../lib/auth');

function generateSlug(title) {
  return title
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
}

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, X-Admin-Uuid, X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version');

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method !== 'PUT') {
    return sendError(res, 405, 'Method not allowed');
  }

  if (!(await requireAdmin(req, res))) return;

  try {
    const { id, title, category, description, author, image_url, content, created_at } = req.body;

    if (!id) {
      return sendError(res, 400, 'Blog ID is required');
    }

    // Build the SET clause dynamically from provided fields.
    const fields = [];
    const values = [];
    let i = 1;
    const set = (col, val) => { fields.push(`${col} = $${i++}`); values.push(val); };

    if (title) set('title', title);
    if (category) set('category', category);
    if (description) set('description', description);
    if (author) set('author', author);
    if (image_url) set('image_url', image_url);
    if (content) set('content', content);
    if (title) set('url_slug', generateSlug(title));
    if (created_at) set('created_at', created_at);

    if (fields.length === 0) {
      return sendError(res, 400, 'No fields to update');
    }

    values.push(id);
    const { rows } = await query(
      `UPDATE news SET ${fields.join(', ')} WHERE id = $${i} RETURNING *`,
      values
    );

    if (rows.length === 0) {
      return sendError(res, 404, 'Blog post not found');
    }

    return sendSuccess(res, { message: 'Blog post updated', data: rows[0] });
  } catch (error) {
    console.error('Error updating blog post:', error);
    return sendError(res, 500, error.message || 'Failed to update blog post');
  }
};
