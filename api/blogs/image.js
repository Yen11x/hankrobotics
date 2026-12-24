const { query } = require('../lib/db');

module.exports = async (req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return res.status(405).end();
  }
  try {
    const { slug, id } = req.query || {};
    if (!slug && !id) {
      return res.status(400).send('slug or id required');
    }
    const result = slug
      ? await query('SELECT image_url FROM news WHERE lower(url_slug) = lower($1) LIMIT 1', [slug])
      : await query('SELECT image_url FROM news WHERE id = $1 LIMIT 1', [id]);

    if (!result.rows.length || !result.rows[0].image_url) {
      return res.status(404).send('Not found');
    }

    const img = String(result.rows[0].image_url).trim();
    const match = img.match(/^data:([^;]+);base64,(.+)$/s);
    if (match) {
      const mime = match[1];
      const buf = Buffer.from(match[2], 'base64');
      res.setHeader('Content-Type', mime);
      res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400');
      res.setHeader('X-Robots-Tag', 'noindex');
      return res.status(200).send(buf);
    }

    if (/^https?:\/\//i.test(img) || img.startsWith('/')) {
      res.setHeader('Cache-Control', 'public, max-age=3600');
      return res.redirect(302, img);
    }

    return res.status(404).send('Not found');
  } catch (error) {
    console.error('Error serving blog image:', error);
    return res.status(500).send('Internal error');
  }
};
