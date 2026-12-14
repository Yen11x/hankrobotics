# Migrating the blog DB: Supabase → DigitalOcean Managed Postgres

The app now talks to Postgres directly via the `pg` driver (`api/lib/db.js`);
there is no more Supabase dependency. Follow these steps to cut over.

## 1. Create the DigitalOcean database
1. DigitalOcean → **Databases → Create → PostgreSQL** (v16 is fine).
2. Once it's up, open the cluster → **Connection details**.
3. **Create a connection pool**: cluster → *Connection Pools* → *Create* →
   database `defaultdb`, mode **Transaction**, name e.g. `blog-pool`.
   Use the **pool's** connection URI for `DATABASE_URL` — it's what keeps
   serverless functions from exhausting connections.

## 2. Move the data from Supabase
Grab your Supabase Postgres connection string from
Supabase → Project Settings → Database → *Connection string* (URI).

```bash
# Dump just the 5 tables (schema + data) from Supabase:
pg_dump "postgresql://postgres:PASS@db.<ref>.supabase.co:5432/postgres" \
  --no-owner --no-privileges \
  -t news -t reviews -t contact_submissions -t tool_submissions -t admin_uuids \
  -f blog_dump.sql

# Restore into DigitalOcean (use the *direct* DB URI here, not the pool):
psql "postgresql://doadmin:PASS@db-host.db.ondigitalocean.com:25060/defaultdb?sslmode=require" \
  -f blog_dump.sql
```

Starting fresh instead? Run `db/schema.sql` against the DO database, then
seed an admin UUID (see the bottom of that file).

## 3. Configure environment variables
Set these in **Vercel → Project → Settings → Environment Variables** (and in a
local `.env` for `npm run dev`). See `.env.example`.

- `DATABASE_URL` → the **connection-pool** URI (`...:25061/...` typically).
- `DATABASE_CA` → *(optional)* the DO CA cert PEM for strict TLS.

Remove the old `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` / `VITE_SUPABASE_URL`
vars once verified — they're no longer read.

## 4. Install & verify
```bash
npm install
node -e "require('dotenv').config(); require('./api/lib/db').query('select count(*) from news').then(r=>console.log('news rows:',r.rows[0].count)).catch(e=>console.error(e.message))"
npm run dev   # then exercise /admin, /blog/<slug>, and the forms
```

## Notes
- Admin auth is unchanged: a UUID in `admin_uuids` (is_active = true), sent as
  `Authorization: Bearer <uuid>`.
- Image uploads are still client-side base64 data URLs stored in `news.image_url`
  (no object storage involved) — unchanged by this migration.
