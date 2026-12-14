// Self-hosted WhatsApp bridge for Hank Robotics lead notifications.
//
// Receives POST /notify from the website's contact form (api/lib/leadWebhook.js)
// and sends a WhatsApp message to the team number. Connects to WhatsApp via the
// multi-device web protocol (Baileys) — scan a QR once with a DEDICATED number.
//
// Env:
//   PORT            Listen port (default 8080)
//   WEBHOOK_SECRET  Shared secret; requests must send matching X-Webhook-Secret
//   TEAM_NUMBER     Recipient, digits only w/ country code (e.g. 17868496871)
//   AUTH_DIR        Where to persist the WhatsApp session (default ./auth)
//
// NOTE: This uses the unofficial WhatsApp Web protocol. It is against WhatsApp's
// Terms and the number can be banned. Use a dedicated number, not your main line.

const express = require('express');
const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
} = require('@whiskeysockets/baileys');
const { Boom } = require('@hapi/boom');
const qrcode = require('qrcode-terminal');
const pino = require('pino');

const PORT = process.env.PORT || 8080;
const SECRET = process.env.WEBHOOK_SECRET || '';
const TEAM_NUMBER = (process.env.TEAM_NUMBER || '').replace(/\D/g, '');
const AUTH_DIR = process.env.AUTH_DIR || './auth';

let sock = null;
let ready = false;

async function start() {
  const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
  const { version } = await fetchLatestBaileysVersion();
  sock = makeWASocket({ version, auth: state, printQRInTerminal: false, logger: pino({ level: 'silent' }) });

  sock.ev.on('creds.update', saveCreds);
  sock.ev.on('connection.update', (u) => {
    const { connection, lastDisconnect, qr } = u;
    if (qr) {
      console.log('\n== Scan this QR in WhatsApp > Linked devices ==');
      qrcode.generate(qr, { small: true });
    }
    if (connection === 'open') { ready = true; console.log('WhatsApp connected.'); }
    if (connection === 'close') {
      ready = false;
      const code = lastDisconnect && lastDisconnect.error instanceof Boom
        ? lastDisconnect.error.output.statusCode : 0;
      const loggedOut = code === DisconnectReason.loggedOut;
      console.log(`Connection closed (code ${code}). Reconnect: ${!loggedOut}`);
      if (!loggedOut) setTimeout(() => start().catch(console.error), 2000);
      else console.log('Logged out — delete the auth folder and restart to re-scan.');
    }
  });
}

function leadText(l) {
  return [
    '🔔 New website lead',
    l.name ? `Name: ${l.name}` : null,
    l.phone ? `Phone: ${l.phone}` : null,
    l.email ? `Email: ${l.email}` : null,
    l.address ? `Address: ${l.address}` : null,
    l.message ? `Message: ${l.message}` : null,
    l.page_url ? `Page: ${l.page_url}` : null,
  ].filter(Boolean).join('\n');
}

const app = express();
app.use(express.json({ limit: '256kb' }));

app.get('/health', (req, res) => res.json({ ok: true, whatsapp: ready ? 'connected' : 'not-connected' }));

app.post('/notify', async (req, res) => {
  if (SECRET && req.get('X-Webhook-Secret') !== SECRET) return res.status(401).json({ error: 'unauthorized' });
  if (!ready || !sock) return res.status(503).json({ error: 'whatsapp_not_ready' });
  const l = req.body || {};
  const to = (l.to ? String(l.to) : TEAM_NUMBER).replace(/\D/g, '');
  if (!to) return res.status(400).json({ error: 'no_recipient' });
  try {
    await sock.sendMessage(`${to}@s.whatsapp.net`, { text: leadText(l) });
    return res.json({ ok: true });
  } catch (e) {
    console.error('send failed:', e.message);
    return res.status(500).json({ error: e.message });
  }
});

app.listen(PORT, () => console.log(`WhatsApp bridge listening on :${PORT}`));
start().catch(console.error);
