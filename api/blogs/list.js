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
    const { rows: posts } = await query('SELECT * FROM news ORDER BY created_at DESC');

    const debugInfo = {
      table: 'news',
      count: posts.length,
      envSet: { database: !!process.env.DATABASE_URL }
    };

    return sendSuccess(res, { posts, debug: debugInfo });
  } catch (error) {
    console.error('Error fetching blog posts:', error);
    return sendError(res, 500, 'Failed to fetch blog posts');
  }
};
