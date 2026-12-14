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

  if (req.method !== 'POST') {
    return sendError(res, 405, 'Method not allowed');
  }

  if (!(await requireAdmin(req, res))) return;

  try {
    const { title, category, description, author, image_url, content, created_at } = req.body;

    if (!title || !category || !description || !author || !image_url || !content) {
      return sendError(res, 400, 'Missing required fields');
    }

    const urlSlug = generateSlug(title);
    const createdAt = created_at || new Date().toISOString();

    const { rows } = await query(
      `INSERT INTO news (title, category, description, author, image_url, content, url_slug, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [title, category, description, author, image_url, content, urlSlug, createdAt]
    );

    return sendSuccess(res, { message: 'Blog post created', data: rows[0] }, 201);
  } catch (error) {
    console.error('Error creating blog post:', error);
    return sendError(res, 500, error.message || 'Failed to create blog post');
  }
};
