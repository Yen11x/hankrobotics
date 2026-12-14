# Hank Robotics — Self-Hosted WhatsApp Bridge

Receives lead webhooks from the website's contact form and sends a WhatsApp
message to your team. Runs on a DigitalOcean droplet. No Meta account required.

> ⚠️ **Ban risk.** This connects via the unofficial WhatsApp Web protocol
> (Baileys). It violates WhatsApp's Terms and the number **can be banned**.
> Use a **dedicated WhatsApp number**, never your main business line.

## How it fits together
```
Website contact form (Vercel)
      │  POST /notify  (JSON lead + X-Webhook-Secret)
      ▼
This bridge (DigitalOcean droplet)  ──sends──▶  Team WhatsApp
```
The site posts to `LEAD_WEBHOOK_URL`; this service sends the WhatsApp. To use
OpenClaw instead of this bridge later, just point `LEAD_WEBHOOK_URL` at OpenClaw's
webhook — the website side doesn't change.

## Deploy on DigitalOcean (Docker droplet)

1. **Create a droplet:** Ubuntu, Basic, $6/mo is enough. SSH in.
2. **Install Docker:**
   ```bash
   apt-get update && apt-get install -y docker.io
   ```
3. **Copy this folder** to the droplet (e.g. `scp -r whatsapp-bridge root@DROPLET_IP:/root/`).
4. **Build:**
   ```bash
   cd /root/whatsapp-bridge
   docker build -t hank-wa-bridge .
   ```
5. **Run** (persist the session in a named volume so you only scan the QR once):
   ```bash
   docker run -d --name wa-bridge --restart unless-stopped \
     -p 8080:8080 \
     -e WEBHOOK_SECRET='paste-a-long-random-secret' \
     -e TEAM_NUMBER='17868496871' \
     -v wa-auth:/app/auth \
     hank-wa-bridge
   ```
6. **Scan the QR (first run only):**
   ```bash
   docker logs -f wa-bridge
   ```
   On the DEDICATED phone: WhatsApp → **Linked devices** → **Link a device** → scan.
   When you see `WhatsApp connected.`, it's live. `Ctrl-C` just stops watching logs.
7. **Verify:**
   ```bash
   curl http://localhost:8080/health        # {"ok":true,"whatsapp":"connected"}
   ```

## Put it behind HTTPS (recommended)
Vercel should call an `https://` URL. Easiest: point a subdomain (e.g.
`bridge.hankrobotics.com`) at the droplet and run Caddy as a reverse proxy:
```bash
apt-get install -y caddy
# /etc/caddy/Caddyfile
bridge.hankrobotics.com {
    reverse_proxy localhost:8080
}
systemctl reload caddy
```
Caddy auto-provisions the TLS cert. Then use `https://bridge.hankrobotics.com/notify`.

## Connect the website
In **Vercel → Project → Settings → Environment Variables** (see the site's `.env.example`):
```
LEAD_WEBHOOK_URL=https://bridge.hankrobotics.com/notify
LEAD_WEBHOOK_SECRET=the-same-long-random-secret
```
Redeploy the site. Submit the contact form → the team number gets a WhatsApp.

## Test the bridge directly
```bash
curl -X POST https://bridge.hankrobotics.com/notify \
  -H 'Content-Type: application/json' \
  -H 'X-Webhook-Secret: the-same-long-random-secret' \
  -d '{"name":"Test Lead","phone":"305-555-1234","email":"t@example.com","message":"Testing"}'
```

## Endpoints
- `GET  /health` → `{ ok, whatsapp: "connected" | "not-connected" }`
- `POST /notify` → send a lead (requires `X-Webhook-Secret`). Optional `to` in the
  body overrides `TEAM_NUMBER` for that message.

## If the number gets logged out / banned
Delete the session and re-scan with a (new) dedicated number:
```bash
docker rm -f wa-bridge && docker volume rm wa-auth
# then re-run step 5 + 6
```
