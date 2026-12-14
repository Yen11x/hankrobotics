const { wrap } = require('../lib/siteEditorHttp');
const db = require('../lib/siteEditorDb');

module.exports = wrap(['GET', 'POST'], async (req, res) => {
  if (req.method === 'GET') {
    const threads = await db.listThreads();
    return res.status(200).json({ threads });
  }
  const thread = await db.createThread(req.body && req.body.title);
  return res.status(201).json({ thread });
});
