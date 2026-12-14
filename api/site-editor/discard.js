const { wrap, httpError, threadIdFrom } = require('../lib/siteEditorHttp');
const db = require('../lib/siteEditorDb');
const gh = require('../lib/github');

module.exports = wrap(['POST'], async (req, res) => {
  const id = threadIdFrom(req);
  const thread = await db.getThread(id);
  if (!thread) throw httpError(404, 'Thread not found');
  if (thread.status !== 'open') throw httpError(409, `This request is already ${thread.status}`);
  try { await gh.deleteBranch(thread.branch); } catch (err) { console.warn('branch delete failed:', err.message); }
  const updated = await db.updateThread(id, { status: 'discarded' });
  return res.status(200).json({ thread: updated });
});
