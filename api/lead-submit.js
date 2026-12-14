// Spam-hardened lead intake proxy.
//
// The website's forms (contact, newsletter, case-study) POST here instead of
// hitting the Make.com / LeadConnector webhooks directly. This lets us enforce
// spam checks SERVER-SIDE (a bot can't skip them) and keeps the webhook URLs out
// of the public browser bundle.
//
// Checks, in order (any failure is silently accepted so bots can't learn):
//   1. Honeypot   — hidden "website" field must be empty.
//   2. Time trap  — form must have been on the page a few seconds (elapsedMs).
//   3. reCAPTCHA  — verified only if RECAPTCHA_SECRET_KEY is set and a token is sent.
//   4. Email sanity — valid format, not a disposable domain.
//
// Env (set these in Vercel — no URLs are hardcoded, so rotated hooks are the only ones used):
//   MAKE_WEBHOOK_URL            Make.com hook (required to forward to Make)
//   LEADCONNECTOR_WEBHOOK_URL   LeadConnector hook (required to forward to LeadConnector)
//   RECAPTCHA_SECRET_KEY        (optional) enables reCAPTCHA v3 verification
//   LEAD_MIN_ELAPSED_MS         (optional) min time-on-page before submit (default 3000)

const MAKE_URL = process.env.MAKE_WEBHOOK_URL || '';
const LC_URL = process.env.LEADCONNECTOR_WEBHOOK_URL || '';
const MIN_ELAPSED = Number(process.env.LEAD_MIN_ELAPSED_MS || 3000);

const DISPOSABLE = new Set([
  'mailinator.com', 'guerrillamail.com', 'guerrillamail.info', '10minutemail.com',
  'tempmail.com', 'temp-mail.org', 'yopmail.com', 'trashmail.com', 'sharklasers.com',
  'getnada.com', 'dispostable.com', 'maildrop.cc', 'fakeinbox.com', 'throwawaymail.com',
  'mailnesia.com', 'mohmal.com', 'emailondeck.com', 'spam4.me', 'grr.la',
]);

// Best-effort in-memory rate limit (per warm serverless instance).
const HITS = new Map(); // ip -> [timestamps]
function rateLimited(ip, max = 5, windowMs = 600000) {
  const now = Date.now();
  const arr = (HITS.get(ip) || []).filter(t => now - t < windowMs);
  arr.push(now);
  HITS.set(ip, arr);
  return arr.length > max;
}

async function verifyRecaptcha(token) {
  const secret = process.env.RECAPTCHA_SECRET_KEY;
  if (!secret) return true;        // not configured → skip
  if (!token) return true;         // no token on this form → rely on honeypot+timing (don't drop)
  try {
    const r = await fetch('https://www.google.com/recaptcha/api/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `secret=${encodeURIComponent(secret)}&response=${encodeURIComponent(token)}`,
    });
    const d = await r.json();
    if (!d.success) return false;
    if (typeof d.score === 'number' && d.score < 0.5) return false; // v3 score gate
    return true;
  } catch (_) { return true; }     // don't block real users on Google outage
}

function extractEmail(payload) {
  const d = (payload && payload.data) || {};
  return d.Email || d['subscriber-email'] || d['Newsletter-email'] || d.email || '';
}

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const body = req.body || {};
  const { payload, honeypot, elapsedMs, recaptchaToken } = body;

  // Reply the same way whether accepted or dropped, so bots can't distinguish.
  const ok = () => res.status(200).json({ ok: true });

  // 1. Honeypot
  if (typeof honeypot === 'string' && honeypot.trim() !== '') { console.warn('lead spam: honeypot'); return ok(); }
  // 2. Time trap
  if (typeof elapsedMs === 'number' && elapsedMs < MIN_ELAPSED) { console.warn('lead spam: too fast', elapsedMs); return ok(); }
  // 3. reCAPTCHA — advisory only. Log a failure but NEVER drop the lead: a
  //    mismatched/misconfigured secret must not silently eat real submissions.
  //    Honeypot + timing + disposable + rate-limit remain hard blocks.
  if (!(await verifyRecaptcha(recaptchaToken))) { console.warn('lead: reCAPTCHA check failed (forwarding anyway — verify RECAPTCHA_SECRET_KEY matches the site key)'); }
  // 4. Email sanity
  const email = String(extractEmail(payload)).trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { console.warn('lead spam: bad email'); return ok(); }
  if (DISPOSABLE.has(email.split('@')[1])) { console.warn('lead spam: disposable'); return ok(); }
  // 5. Rate limit
  const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
  if (rateLimited(ip)) { console.warn('lead spam: rate limit', ip); return ok(); }

  if (!payload || typeof payload !== 'object') return res.status(400).json({ error: 'Missing payload' });

  // Passed every check → forward to the configured webhooks, server-side.
  const forward = (url) => fetch(url, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  }).then(r => r.ok).catch(() => false);

  const targets = [MAKE_URL, LC_URL].filter(Boolean);
  if (targets.length === 0) {
    console.error('No webhook URLs configured — set MAKE_WEBHOOK_URL and/or LEADCONNECTOR_WEBHOOK_URL in Vercel.');
    return res.status(200).json({ ok: true, forwarded: false });
  }
  const results = await Promise.all(targets.map(forward));
  if (results.some(Boolean)) return res.status(200).json({ ok: true, forwarded: true });
  return res.status(502).json({ error: 'Downstream webhook failed' });
};
