// POST /api/figma/webhook — receiver for Figma webhooks (FILE_UPDATE or
// FILE_VERSION_UPDATE). Verifies the passcode, scans the file for new or
// changed page frames and hands the builds to GitHub Actions. Register it with
// `npm run figma:webhook -- create` (see docs/figma-integration.md).
const crypto = require('crypto');
const sync = require('../lib/figmaSync');

let waitUntil = null;
try { ({ waitUntil } = require('@vercel/functions')); } catch (_) { /* local dev */ }

function safeEqual(a, b) {
  const ba = Buffer.from(String(a)); const bb = Buffer.from(String(b));
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const expected = process.env.FIGMA_WEBHOOK_PASSCODE;
  if (!expected || !body.passcode || !safeEqual(body.passcode, expected)) {
    return res.status(401).json({ error: 'Invalid passcode' });
  }
  const event = String(body.event_type || '');
  if (event === 'PING') return res.status(200).json({ ok: true, event });
  if (!['FILE_UPDATE', 'FILE_VERSION_UPDATE'].includes(event)) return res.status(200).json({ ok: true, event, ignored: true });

  const watched = process.env.FIGMA_FILE_KEY;
  const fileKey = String(body.file_key || '');
  if (!fileKey || (watched && fileKey !== watched)) return res.status(200).json({ ok: true, event, ignored: true, reason: 'other file' });

  const work = sync.syncAndDispatch({ fileKey })
    .then((s) => console.log(`figma ${event} ${fileKey}: new=${s.new} changed=${s.changed} pending=${s.pending} dispatched=${s.dispatched}`))
    .catch((err) => console.error('figma webhook sync failed:', err));

  if (waitUntil) {
    try { waitUntil(work); return res.status(200).json({ ok: true, event, queued: true }); } catch (_) { /* fall through */ }
  }
  await work;
  return res.status(200).json({ ok: true, event, queued: true });
};
