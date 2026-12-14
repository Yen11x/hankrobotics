// Generic lead webhook.
//
// POSTs a form submission to a self-hosted service (e.g. a WhatsApp bridge or an
// OpenClaw instance running on a DigitalOcean droplet), which then delivers the
// notification. Keeps the form decoupled from whatever sends the WhatsApp — swap
// the backend without touching this site.
//
// Env:
//   LEAD_WEBHOOK_URL     Full URL of your DO service endpoint (e.g. https://bridge.example.com/notify)
//   LEAD_WEBHOOK_SECRET  (recommended) shared secret; sent as the X-Webhook-Secret header
//
// If LEAD_WEBHOOK_URL isn't set, this is a no-op — the form still works normally.

async function postLeadWebhook(lead = {}) {
  const url = process.env.LEAD_WEBHOOK_URL;
  if (!url) return { skipped: 'lead_webhook_not_configured' };

  const headers = { 'Content-Type': 'application/json' };
  if (process.env.LEAD_WEBHOOK_SECRET) headers['X-Webhook-Secret'] = process.env.LEAD_WEBHOOK_SECRET;

  const resp = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      name: lead.name || '',
      email: lead.email || '',
      phone: lead.phone || '',
      address: lead.address || '',
      message: lead.message || '',
      page_url: lead.page_url || '',
      source: 'hankrobotics-contact-form',
    }),
  });
  if (!resp.ok) {
    const text = await resp.text().catch(() => '');
    throw new Error(`Lead webhook ${resp.status}: ${text.slice(0, 300)}`);
  }
  return { ok: true, status: resp.status };
}

module.exports = { postLeadWebhook };
