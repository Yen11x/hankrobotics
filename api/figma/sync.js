// GET|POST /api/figma/sync — admin trigger (Authorization: Bearer <admin uuid>)
// or cron (Authorization: Bearer <CRON_SECRET>).
//   ?scan=0            skip the Figma scan
//   ?dispatch=0        do not start the GitHub Actions builder
//   ?build=1           build one queued page right here (local dev only; a
//                      page build takes longer than a serverless function may run)
//   body/query node_id or name   queue that frame (then scan/dispatch as above)
const crypto = require('crypto');
const { verifyAdmin } = require('../lib/auth');
const { sendError } = require('../lib/errorHandler');
const sync = require('../lib/figmaSync');

function bearer(req) {
  const m = String(req.headers.authorization || '').match(/^Bearer\s+(.+)$/i);
  return m ? m[1].trim() : '';
}

function flag(v, dflt) {
  if (v === undefined || v === null || v === '') return dflt;
  return !/^(0|false|no|off)$/i.test(String(v));
}

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, X-Admin-Uuid, Content-Type');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (!['GET', 'POST'].includes(req.method)) return sendError(res, 405, 'Method not allowed');

  const cron = process.env.CRON_SECRET;
  const tok = bearer(req);
  const isCron = !!cron && tok.length === cron.length && crypto.timingSafeEqual(Buffer.from(tok), Buffer.from(cron));
  if (!isCron && !(await verifyAdmin(req)).valid) return sendError(res, 401, 'Unauthorized');
  if (!process.env.FIGMA_TOKEN || !process.env.FIGMA_FILE_KEY) return res.status(200).json({ ok: false, error: 'Figma sync is not configured (FIGMA_TOKEN / FIGMA_FILE_KEY)' });

  const params = { ...(req.query || {}), ...(req.body && typeof req.body === 'object' ? req.body : {}) };
  const out = { ok: true };
  try {
    if (params.node_id || params.name) out.queued = await sync.queueFrame({ ref: params.node_id || params.name });
    if (flag(params.scan, true)) out.scan = await sync.scan();
    if (flag(params.build, false)) out.built = await sync.buildNext();
    if (flag(params.dispatch, true)) {
      const pending = out.scan ? out.scan.pending : 1;
      out.dispatched = pending > 0 ? await sync.dispatchBuilds(process.env.FIGMA_FILE_KEY) : false;
    }
    return res.status(200).json(out);
  } catch (err) {
    console.error('figma sync:', err);
    return sendError(res, err.status === 403 ? 502 : 500, err.message);
  }
};
