const { query } = require('../lib/db');
const { sendError, sendSuccess } = require('../lib/errorHandler');
const { postQuoteToGhl } = require('../lib/ghlWebhook');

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
    const {
      type,
      first_name,
      last_name,
      email,
      phone,
      company_name,
      address,
      floors,
      building_type,
      estimate_method,
      window_count,
      sqft,
      last_cleaned,
      surface_type,
      size_type,
      roof_pitch,
      roof_material,
      condition,
      text_updates,
      low_estimate,
      high_estimate,
      submitted_at,
      page_url
    } = req.body;

    if (!email || !type) {
      return sendError(res, 400, 'Missing required fields: email, type');
    }

    // 1. Save to the database. A DB failure is logged but does not stop the
    //    lead from reaching GoHighLevel below.
    let saved = null;
    try {
      const { rows } = await query(
        `INSERT INTO tool_submissions
          (type, first_name, last_name, email, phone, company_name, address, floors, building_type,
           estimate_method, window_count, sqft, last_cleaned, surface_type, size_type, roof_pitch,
           roof_material, condition, text_updates, low_estimate, high_estimate, submitted_at, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23)
         RETURNING *`,
        [
          type,
          first_name || null,
          last_name || null,
          email,
          phone || null,
          company_name || null,
          address || null,
          parseInt(floors) || null,
          building_type || null,
          estimate_method || null,
          parseInt(window_count) || null,
          parseFloat(sqft) || null,
          last_cleaned || null,
          surface_type || null,
          size_type || null,
          roof_pitch || null,
          roof_material || null,
          condition || null,
          !!text_updates,
          parseFloat(low_estimate) || null,
          parseFloat(high_estimate) || null,
          submitted_at || new Date().toISOString(),
          new Date().toISOString()
        ]
      );
      saved = rows[0];
    } catch (err) {
      console.error('Tool submission: DB insert failed:', err.message);
    }

    // 2. Forward the quote to the GoHighLevel webhook (server-side, timeboxed).
    let ghl = { ok: false };
    try {
      ghl = await postQuoteToGhl({ ...req.body, submission_id: saved ? saved.id : null });
      if (ghl.skipped) console.log('GHL quote webhook skipped:', ghl.skipped);
      else console.log('GHL quote webhook delivered');
    } catch (ghlErr) {
      console.error('GHL quote webhook failed:', ghlErr.message);
    }

    if (!saved && !(ghl.ok || ghl.skipped)) {
      return sendError(res, 500, 'Failed to submit tool form');
    }

    return sendSuccess(res, {
      message: 'Tool submission recorded successfully',
      data: saved,
      saved: !!saved,
      ghl_forwarded: !!ghl.ok
    }, 201);
  } catch (error) {
    console.error('Error submitting tool form:', error);
    return sendError(res, 500, 'Failed to submit tool form');
  }
};
