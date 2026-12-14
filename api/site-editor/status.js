const { wrap, httpError, threadIdFrom } = require('../lib/siteEditorHttp');
const db = require('../lib/siteEditorDb');
const vercel = require('../lib/vercelDeploy');

const PROD_URL = 'https://www.hankrobotics.com';

module.exports = wrap(['GET'], async (req, res) => {
  const id = threadIdFrom(req);
  const thread = await db.getThread(id);
  if (!thread) throw httpError(404, 'Thread not found');

  let preview = { state: 'none', url: null };
  let production = { state: 'none', url: PROD_URL };
  const warnings = [];

  try {
    if (thread.head_sha && thread.status === 'open') {
      const d = await vercel.latestForRef(thread.branch, thread.head_sha);
      if (d) preview = { state: d.state, url: d.state === 'ready' ? d.url : d.url };
      else preview = { state: 'building', url: null }; // the Action has not created it yet
    }
    if (thread.approved_sha) {
      const d = await vercel.productionForSha(thread.approved_sha);
      if (d) production = { state: d.state, url: PROD_URL };
      else {
        const age = Date.now() - new Date(thread.approved_at || thread.updated_at).getTime();
        production = { state: age < 20 * 60 * 1000 ? 'building' : 'none', url: PROD_URL };
      }
    }
  } catch (err) {
    warnings.push(err.message);
  }

  return res.status(200).json({ thread, preview, production, warnings });
});
