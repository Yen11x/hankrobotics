const { query } = require('./db');

// Extracts the admin token from the request.
// Accepts either `Authorization: Bearer <uuid>` or an `x-admin-uuid` header.
function getAdminToken(req) {
  const authHeader = req.headers['authorization'] || req.headers['Authorization'];
  if (authHeader && typeof authHeader === 'string') {
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (match) return match[1].trim();
  }

  const alt = req.headers['x-admin-uuid'];
  if (alt) return String(alt).trim();

  return null;
}

// Verifies the request carries a valid, active admin UUID.
// Returns { valid: boolean, uuid?: string }. Never throws.
async function verifyAdmin(req) {
  const token = getAdminToken(req);
  if (!token || typeof token !== 'string' || token.length < 3) {
    return { valid: false };
  }

  try {
    const { rows } = await query(
      'SELECT uuid FROM admin_uuids WHERE lower(uuid) = lower($1) AND is_active = true LIMIT 1',
      [token]
    );
    if (rows.length === 0) return { valid: false };
    return { valid: true, uuid: rows[0].uuid };
  } catch (err) {
    console.error('Auth: query error:', err.message || err);
    return { valid: false };
  }
}

// Guard helper for handlers: verifies admin and sends 401 on failure.
// Returns true when authorized, false when the response has already been sent.
async function requireAdmin(req, res) {
  const auth = await verifyAdmin(req);
  if (!auth.valid) {
    res.status(401).json({ error: 'Unauthorized' });
    return false;
  }
  return true;
}

module.exports = { getAdminToken, verifyAdmin, requireAdmin };
