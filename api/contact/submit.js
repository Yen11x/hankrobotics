const { query } = require('../lib/db');
const { sendError, sendSuccess } = require('../lib/errorHandler');
const { postLeadWebhook } = require('../lib/leadWebhook');

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
  res.setHeader('Access-Control-Allow-Headers', 'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version');

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method !== 'POST') {
    return sendError(res, 405, 'Method not allowed');
  }

  try {
    // Thank-you question ("what almost stopped you?"): appends the answer to the
    // submission it belongs to. Only once, and only within 30 minutes of it.
    if (req.body && req.body.feedback_for) {
      const id = String(req.body.feedback_for).slice(0, 64);
      const answer = String(req.body.feedback || '').trim().slice(0, 1000);
      if (!id || !answer) return sendError(res, 400, 'Missing feedback');
      await query(
        `UPDATE contact_submissions
            SET message = COALESCE(message, '') || E'\n\n[What almost stopped them] ' || $1
          WHERE id::text = $2
            AND created_at > NOW() - INTERVAL '30 minutes'
            AND COALESCE(message, '') NOT LIKE '%[What almost stopped them]%'`,
        [answer, id]
      );
      return sendSuccess(res, { message: 'Thanks for the feedback' });
    }

    const {
      name,
      email,
      phone,
      address,
      message,
      recaptcha_token,
      page_url,
      submitted_at
    } = req.body;

    if (!name || !email) {
      return sendError(res, 400, 'Missing required fields: name, email');
    }

    // Verify reCAPTCHA — advisory only. Log a failure but don't reject the lead,
    // so a mismatched/misconfigured secret can't silently block real submissions.
    if (process.env.RECAPTCHA_SECRET_KEY && recaptcha_token) {
      try {
        const verifyUrl = `https://www.google.com/recaptcha/api/siteverify?secret=${process.env.RECAPTCHA_SECRET_KEY}&response=${recaptcha_token}`;
        const verifyRes = await fetch(verifyUrl, { method: 'POST' });
        const verifyData = await verifyRes.json();
        if (!verifyData.success) {
          console.warn('contact: reCAPTCHA check failed (accepting anyway — verify RECAPTCHA_SECRET_KEY matches the site key)');
        }
      } catch (e) {
        console.warn('contact: reCAPTCHA verify errored (accepting anyway):', e.message);
      }
    }

    const { rows } = await query(
      `INSERT INTO contact_submissions (name, email, phone, address, message, page_url, submitted_at, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [name, email, phone || null, address || null, message || '', page_url || null,
       submitted_at || new Date().toISOString(), new Date().toISOString()]
    );

    // Forward the lead to the self-hosted WhatsApp bridge / OpenClaw on DigitalOcean
    // so the team is notified on WhatsApp. Guarded + timeboxed so a slow/failed
    // bridge can never break the form.
    try {
      const wa = await Promise.race([
        postLeadWebhook({ name, phone, email, address, message, page_url }),
        new Promise((_, reject) => setTimeout(() => reject(new Error('lead_webhook_timeout')), 8000)),
      ]);
      if (wa && wa.skipped) console.log('Lead webhook skipped:', wa.skipped);
      else console.log('Lead webhook delivered');
    } catch (waErr) {
      console.error('Lead webhook failed (form still saved):', waErr.message);
    }

    return sendSuccess(res, {
      message: 'Contact form submitted successfully',
      data: rows[0]
    }, 201);
  } catch (error) {
    console.error('Error submitting contact form:', error);
    return sendError(res, 500, 'Failed to submit contact form');
  }
};
