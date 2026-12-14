const { query } = require('../lib/db');
const { sendError, sendSuccess } = require('../lib/errorHandler');

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
  res.setHeader('Access-Control-Allow-Headers', 'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version');
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600');

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method !== 'GET') {
    return sendError(res, 405, 'Method not allowed');
  }

  try {
    const { slug, id } = req.query;

    if (!slug && !id) {
      return sendError(res, 400, 'Either slug or id is required');
    }

    let result;
    if (slug) {
      result = await query('SELECT * FROM news WHERE lower(url_slug) = lower($1) LIMIT 1', [slug]);
    } else {
      result = await query('SELECT * FROM news WHERE id = $1 LIMIT 1', [id]);
    }

    if (result.rows.length === 0) {
      return sendError(res, 404, 'Blog post not found');
    }

    return sendSuccess(res, { post: result.rows[0] });
  } catch (error) {
    console.error('Error fetching blog post:', error);
    return sendError(res, 500, 'Failed to fetch blog post');
  }
};
