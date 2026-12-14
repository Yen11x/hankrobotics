// POST /api/site-editor/message — send an admin request to the site agent.
const { wrap, httpError, threadIdFrom } = require('../lib/siteEditorHttp');
const db = require('../lib/siteEditorDb');
const { runSiteAgent } = require('../lib/siteAgent');

const ACCEPTED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf', 'text/plain', 'text/markdown']);
const MAX_TOTAL_BYTES = 4 * 1024 * 1024;
const MAX_ATTACHMENTS = 6;
const MAX_HISTORY = 30;

function parseAttachments(raw) {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw)) throw httpError(400, 'attachments must be an array');
  if (raw.length > MAX_ATTACHMENTS) throw httpError(400, `At most ${MAX_ATTACHMENTS} attachments per message`);
  let total = 0;
  return raw.map((a, i) => {
    if (!a || typeof a !== 'object') throw httpError(400, `attachment ${i + 1} is invalid`);
    const type = String(a.type || '').toLowerCase();
    if (!ACCEPTED_TYPES.has(type)) throw httpError(400, `attachment ${i + 1}: type ${type || '(none)'} is not accepted`);
    const data = String(a.data || '').replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, '');
    if (!data || !/^[A-Za-z0-9+/]+=*$/.test(data)) throw httpError(400, `attachment ${i + 1}: data must be base64`);
    const size = Math.floor((data.length * 3) / 4) - (data.endsWith('==') ? 2 : data.endsWith('=') ? 1 : 0);
    total += size;
    if (total > MAX_TOTAL_BYTES) throw httpError(413, 'Attachments are too large (4 MB total limit)');
    const name = String(a.name || `attachment-${i + 1}`).slice(0, 120);
    return { name, type, data, size };
  });
}

module.exports = wrap(['POST'], async (req, res) => {
  const id = threadIdFrom(req);
  const text = typeof req.body.text === 'string' ? req.body.text.trim() : '';
  const attachments = parseAttachments(req.body.attachments);
  if (!text && !attachments.length) throw httpError(400, 'Write a request or attach a file');
  if (text.length > 8000) throw httpError(400, 'Request text is too long (8000 characters max)');

  const thread = await db.getThread(id);
  if (!thread) throw httpError(404, 'Thread not found');
  if (thread.status !== 'open') throw httpError(409, `This request is ${thread.status}; start a new one`);

  const history = (await db.listMessages(id)).slice(-MAX_HISTORY).map((m) => ({ role: m.role, content: m.content }));

  const userMessage = await db.addMessage(id, 'user', text, {
    attachments: attachments.map((a) => ({ name: a.name, type: a.type, size: a.size })),
  });
  if (thread.title === 'New request' && text) {
    await db.updateThread(id, { title: text.split('\n')[0].slice(0, 80) });
  }

  let result;
  try {
    result = await runSiteAgent({ thread, history, text, attachments });
  } catch (err) {
    console.error('site agent failed:', err);
    const failure = await db.addMessage(id, 'assistant', `Something went wrong and no changes were made: ${err.message}`, { error: err.message, changes: [], commit_sha: null, branch: thread.branch });
    return res.status(200).json({ message: failure, thread: await db.getThread(id), changes: [], commit_sha: null, branch: thread.branch, error: err.message });
  }

  const meta = { changes: result.changes, commit_sha: result.commitSha, branch: thread.branch, usage: result.usage };
  const assistantMessage = await db.addMessage(id, 'assistant', result.text, meta);
  const fields = {};
  if (result.commitSha) { fields.head_sha = result.commitSha; if (!thread.base_sha) fields.base_sha = result.baseSha; }
  const updated = Object.keys(fields).length ? await db.updateThread(id, fields) : await db.getThread(id);

  return res.status(200).json({
    message: assistantMessage,
    user_message: userMessage,
    thread: updated,
    changes: result.changes,
    commit_sha: result.commitSha,
    branch: thread.branch,
  });
});
