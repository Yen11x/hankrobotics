const { wrap, httpError, threadIdFrom } = require('../lib/siteEditorHttp');
const db = require('../lib/siteEditorDb');

module.exports = wrap(['GET'], async (req, res) => {
  const id = threadIdFrom(req);
  const thread = await db.getThread(id);
  if (!thread) throw httpError(404, 'Thread not found');
  const messages = await db.listMessages(id);
  return res.status(200).json({ thread, messages });
});
