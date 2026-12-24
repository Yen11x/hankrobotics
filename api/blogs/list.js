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
    const { rows: posts } = await query(`
      SELECT
        id,
        title,
        category,
        description,
        author,
        url_slug,
        created_at,
        updated_at,
        CASE
          WHEN image_url LIKE 'data:%' AND url_slug IS NOT NULL AND url_slug <> ''
            THEN '/api/blogs/image?slug=' || url_slug
          WHEN image_url LIKE 'data:%'
            THEN '/api/blogs/image?id=' || id::text
          ELSE image_url
        END AS image_url
      FROM news
      ORDER BY created_at DESC
    `);

    return sendSuccess(res, { posts, count: posts.length });
  } catch (error) {
    console.error('Error fetching blog posts:', error);
    return sendError(res, 500, 'Failed to fetch blog posts');
  }
};
