// Shared request wrapper for /api/site-editor/* handlers: CORS, method check,
// admin auth, schema bootstrap, error reporting.
const { requireAdmin } = require('./auth');
const { sendError } = require('./errorHandler');
const { ensureSchema } = require('./siteEditorDb');

function wrap(methods, fn) {
  return async (req, res) => {
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,POST');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, X-Admin-Uuid, Content-Type, Accept');
    if (req.method === 'OPTIONS') { res.status(200).end(); return; }
    if (!methods.includes(req.method)) return sendError(res, 405, 'Method not allowed');
    if (!(await requireAdmin(req, res))) return;
    try {
      await ensureSchema();
      await fn(req, res);
    } catch (err) {
      console.error(`site-editor ${req.method} ${req.url}:`, err);
      const status = err.httpStatus || 500;
      return sendError(res, status, err.publicMessage || err.message || 'Internal server error');
    }
  };
}

function httpError(status, message) {
  const err = new Error(message);
  err.httpStatus = status;
  err.publicMessage = message;
  return err;
}

function threadIdFrom(req) {
  const raw = req.method === 'GET' ? (req.query && req.query.thread_id) : (req.body && req.body.thread_id);
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) throw httpError(400, 'thread_id is required');
  return id;
}

module.exports = { wrap, httpError, threadIdFrom };
