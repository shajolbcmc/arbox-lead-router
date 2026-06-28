# Arbox Lead Routing Automation

Rule-based lead routing app for Facebook Lead Ads, website forms, and manual leads.

## What it does

1. Receives leads from Facebook, website forms, or manual admin entry.
2. Normalizes payloads into one `LeadData` format.
3. Validates required contact data.
4. Checks duplicates by phone/email.
5. Routes the lead to a configured branch using priority rules.
6. Sends the lead to Arbox through a configurable generic API client.
7. Logs every step and optionally prepares Google Sheets logging.

Google Sheets is intentionally optional. Arbox fields are configurable placeholders until real API docs are supplied.

## Local setup

This Vercel-ready version uses PostgreSQL, not SQLite. Create a hosted PostgreSQL database first, then use its connection string in `.env`.

```bash
npm install
cp .env.example .env
# edit DATABASE_URL in .env
npm run db:generate
npm run db:push
npm run dev
```

Open:

```text
http://localhost:3000
```

## Vercel deployment

1. Push this project to GitHub.
2. Create a PostgreSQL database using Vercel Marketplace/Prisma Postgres, Neon, Supabase, or another hosted PostgreSQL provider.
3. In Vercel project settings, add:

```text
DATABASE_URL=your_postgres_connection_string
NEXT_PUBLIC_APP_URL=https://your-vercel-domain.vercel.app
```

4. Deploy. The project includes `postinstall: prisma generate` and `vercel-build: prisma generate && next build`.
5. After deployment, run the database schema setup once from your local machine:

```bash
DATABASE_URL=your_production_postgres_url npm run db:push
```

For production teams, replace `db:push` with Prisma migrations:

```bash
npm run db:migrate:dev -- --name init
git add prisma/migrations
git commit -m "add initial prisma migration"
# Vercel/CI can then use:
npm run db:migrate
```

## Required settings to fill later

Go to `/settings` and configure:

- Arbox API Base URL
- Arbox token/key
- Auth type
- Lead create endpoint
- Facebook verify token and app secret
- Website webhook secret
- Branches
- Routing rules
- Google Sheets settings, if needed

## Testing manual lead

1. Go to `/settings`.
2. Add at least one branch.
3. Add a routing rule, or select a branch manually in `/leads/new`.
4. Go to `/leads/new` and submit a lead.
5. If Arbox settings are missing, the lead will be marked failed with a clear error.

## Testing website webhook

```bash
curl -X POST http://localhost:3000/api/webhooks/website \
  -H "Content-Type: application/json" \
  -H "x-webhook-secret: YOUR_SECRET_FROM_SETTINGS" \
  -d '{"full_name":"Test Lead","phone":"+972501234567","email":"test@example.com","city":"Tel Aviv","campaign_name":"Tel Aviv Trial"}'
```

## Facebook webhook verification

Set the verify token in `/settings`, then configure Meta webhook URL:

```text
https://your-domain.com/api/webhooks/facebook
```

The GET verification route supports `hub.mode`, `hub.verify_token`, and `hub.challenge`.

## Notes

- Do not store secrets in frontend code.
- Current secret storage is database-backed but not encrypted at rest. See TODO in `settings-service.ts`.
- Google Sheets logger is a placeholder module so the app remains runnable without Google API dependencies.
- Replace generic Arbox payload mapping after receiving the official Arbox API docs.
- SQLite is not used in this Vercel-ready version because Vercel serverless functions do not provide a permanent local filesystem for SQLite writes.
