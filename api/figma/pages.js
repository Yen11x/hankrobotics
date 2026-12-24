// GET /api/figma/pages — admin view of the Figma frame -> page mapping and
// build status (Authorization: Bearer <admin uuid>).
const { requireAdmin } = require('../lib/auth');
const { sendError } = require('../lib/errorHandler');
const fdb = require('../lib/figmaDb');
const { figmaLink } = require('../lib/figmaSync');

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, X-Admin-Uuid, Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'GET') return sendError(res, 405, 'Method not allowed');
  if (!(await requireAdmin(req, res))) return;
  try {
    await fdb.ensureSchema();
    const pages = (await fdb.listPages(process.env.FIGMA_FILE_KEY || null)).map((p) => ({ ...p, figma_url: figmaLink(p.file_key, p.node_id) }));
    return res.status(200).json({ file_key: process.env.FIGMA_FILE_KEY || null, pages });
  } catch (err) {
    console.error('figma pages:', err);
    return sendError(res, 500, err.message);
  }
};
