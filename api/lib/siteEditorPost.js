// Shared "send a request to the site agent on a thread" flow, used by the admin
// chat endpoint (api/site-editor/message.js) and by the Figma sync.
const db = require('./siteEditorDb');
const { runSiteAgent } = require('./siteAgent');

const MAX_HISTORY = 30;

/**
 * @param {object} opts
 * @param {object} opts.thread       an open thread row
 * @param {string} opts.text         the request text
 * @param {Array}  [opts.attachments] [{ name, type, data (base64), size }]
 * @param {object} [opts.agent]      extra runSiteAgent options, e.g. { maxTokens }
 * @param {string} [opts.source]     stored in the user message meta, e.g. 'figma'
 */
async function postToThread({ thread, text, attachments = [], agent = {}, source }) {
  const id = thread.id;
  const history = (await db.listMessages(id)).slice(-MAX_HISTORY).map((m) => ({ role: m.role, content: m.content }));

  const userMessage = await db.addMessage(id, 'user', text, {
    attachments: attachments.map((a) => ({ name: a.name, type: a.type, size: a.size })),
    ...(source ? { source } : {}),
  });
  if (thread.title === 'New request' && text) {
    await db.updateThread(id, { title: text.split('\n')[0].slice(0, 80) });
  }

  let result;
  try {
    result = await runSiteAgent({ thread, history, text, attachments, ...agent });
  } catch (err) {
    console.error('site agent failed:', err);
    const failure = await db.addMessage(id, 'assistant', `Something went wrong and no changes were made: ${err.message}`, { error: err.message, changes: [], commit_sha: null, branch: thread.branch });
    return { message: failure, user_message: userMessage, thread: await db.getThread(id), changes: [], commit_sha: null, branch: thread.branch, error: err.message };
  }

  const meta = { changes: result.changes, commit_sha: result.commitSha, branch: thread.branch, usage: result.usage };
  const assistantMessage = await db.addMessage(id, 'assistant', result.text, meta);
  const fields = {};
  if (result.commitSha) { fields.head_sha = result.commitSha; if (!thread.base_sha) fields.base_sha = result.baseSha; }
  const updated = Object.keys(fields).length ? await db.updateThread(id, fields) : await db.getThread(id);

  return { message: assistantMessage, user_message: userMessage, thread: updated, changes: result.changes, commit_sha: result.commitSha, branch: thread.branch, text: result.text };
}

module.exports = { postToThread };
