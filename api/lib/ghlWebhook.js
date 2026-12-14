// GoHighLevel (LeadConnector) inbound webhook for the instant quote tool.
//
// Every completed estimate on /property-cleaning-tools is POSTed here, server-side,
// so the webhook URL never ships to the browser.
//
// Env:
//   GHL_QUOTE_WEBHOOK_URL  Override the destination. Set to "off" to disable.

const DEFAULT_URL = 'https://services.leadconnectorhq.com/hooks/GpNnN3ri1f2JSYBcLH0t/webhook-trigger/01dbe14c-ba6f-4547-b00d-14ba4eaf3fec';
const TIMEOUT_MS = 8000;

function money(n) {
  return n == null || isNaN(n) ? '' : '$' + Number(n).toLocaleString('en-US', { maximumFractionDigits: 0 });
}

// Flattens a tool submission into a GHL-friendly payload (snake_case, strings/numbers only).
function buildQuotePayload(s = {}) {
  const low = s.low_estimate != null ? Number(s.low_estimate) : null;
  const high = s.high_estimate != null ? Number(s.high_estimate) : null;
  const fullName = [s.first_name, s.last_name].filter(Boolean).join(' ').trim();
  return {
    source: 'hankrobotics-instant-quote',
    form_name: 'Instant Quote Tool',
    quote_type: s.type || '',
    first_name: s.first_name || '',
    last_name: s.last_name || '',
    full_name: fullName,
    email: s.email || '',
    phone: s.phone || '',
    company_name: s.company_name || '',
    address: s.address || '',
    floors: s.floors ?? '',
    building_type: s.building_type || '',
    estimate_method: s.estimate_method || '',
    window_count: s.window_count ?? '',
    sqft: s.sqft ?? '',
    last_cleaned: s.last_cleaned || '',
    surface_type: s.surface_type || '',
    size_type: s.size_type || '',
    roof_pitch: s.roof_pitch || '',
    roof_material: s.roof_material || '',
    condition: s.condition || '',
    text_updates: !!s.text_updates,
    estimate_low: low,
    estimate_high: high,
    estimate_range: low != null && high != null ? (low === high ? money(low) : `${money(low)} - ${money(high)}`) : '',
    page_url: s.page_url || '',
    submission_id: s.submission_id ?? '',
    submitted_at: s.submitted_at || new Date().toISOString(),
  };
}

async function postQuoteToGhl(submission) {
  const url = process.env.GHL_QUOTE_WEBHOOK_URL || DEFAULT_URL;
  if (!url || url.toLowerCase() === 'off') return { skipped: 'ghl_quote_webhook_disabled' };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(buildQuotePayload(submission)),
      signal: controller.signal,
    });
    if (!resp.ok) {
      const text = await resp.text().catch(() => '');
      throw new Error(`GHL webhook ${resp.status}: ${text.slice(0, 300)}`);
    }
    return { ok: true, status: resp.status };
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { postQuoteToGhl, buildQuotePayload };
