const { query } = require('./lib/db');

// Diagnostic endpoint: confirms the serverless function can reach Postgres.
// Safe to remove after the migration is verified.
module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');

  const database_url_set = !!process.env.DATABASE_URL;

  try {
    const { rows } = await query('SELECT 1 AS ok, (SELECT count(*) FROM news) AS posts');
    return res.status(200).json({
      ok: true,
      database_url_set,
      db: rows[0].ok,
      posts: Number(rows[0].posts)
    });
  } catch (e) {
    return res.status(500).json({
      ok: false,
      database_url_set,
      error: e.message
    });
  }
};
