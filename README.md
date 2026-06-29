# Arbox Lead Routing Automation

Production-ready lead routing system. Receives leads from Facebook Lead Ads, website forms,
and manual entry — validates, deduplicates, routes to the correct Arbox branch, sends via
Arbox API, and logs every step.

**Rule-based only. No AI in V1.**

---

## Tech Stack

- Next.js 14+ App Router
- TypeScript (strict)
- Tailwind CSS
- JSON-file database (drop-in replaceable with Prisma + SQLite/PostgreSQL)
- No paid services required for V1

---

## Quick Start

```bash
# 1. Clone and install
cd arbox-lead-router
npm install

# 2. Set up environment
cp .env.example .env
# Edit .env — only DATABASE_URL is required for local dev

# 3. Run locally
npm run dev
# → http://localhost:3000
```

That's it. The JSON database initialises automatically on first run.

---

## Admin Login Security

The dashboard, leads pages, settings pages, and private API endpoints are protected by an admin login.

Add these variables locally and in Vercel Environment Variables:

```env
ADMIN_PASSWORD="your-strong-admin-password"
ADMIN_SESSION_SECRET="long-random-session-secret-at-least-32-chars"
```

Public endpoints that remain available without login:

- `/login`
- `/api/auth/login`
- `/api/auth/logout`
- `/api/health`
- `/api/webhooks/facebook`
- `/api/webhooks/website`

Webhook endpoints still require their own verify token/signature or website webhook secret.

---

## Lead Import / Export

The `/leads` page includes:

- **Export CSV** — downloads all leads matching the current status/source filters.
- **Import CSV** — uploads leads from a CSV file.

Required import columns:

```csv
fullName,phone,email
```

Optional columns:

```csv
source,campaignName,formName,city,selectedBranch,message
```

By default, imported leads are saved to the dashboard only. Use the checkbox **Send imported leads to Arbox** only when you intentionally want to run the imported rows through the full Arbox sending pipeline.

---

## Project Structure

```
arbox-lead-router/
├── app/
│   ├── page.tsx                     # Dashboard
│   ├── leads/
│   │   ├── page.tsx                 # Lead list with filters
│   │   ├── new/page.tsx             # Manual lead entry
│   │   └── [id]/page.tsx            # Lead detail + event timeline
│   ├── settings/
│   │   ├── page.tsx                 # All API credentials + config
│   │   ├── branches/page.tsx        # Branch manager
│   │   └── routing/page.tsx         # Routing rules manager
│   └── api/
│       ├── health/route.ts
│       ├── stats/route.ts
│       ├── leads/route.ts           # GET list
│       ├── leads/manual/route.ts    # POST manual submission
│       ├── leads/[id]/route.ts      # GET detail / PATCH status
│       ├── leads/[id]/retry/route.ts
│       ├── branches/route.ts
│       ├── branches/[id]/route.ts
│       ├── routing-rules/route.ts
│       ├── routing-rules/[id]/route.ts
│       ├── settings/route.ts
│       ├── webhooks/
│       │   ├── facebook/route.ts    # GET verify + POST receive
│       │   └── website/route.ts     # POST with x-webhook-secret
│       └── test/
│           ├── arbox/route.ts
│           └── google-sheets/route.ts
├── components/
│   ├── layout/Sidebar.tsx
│   └── ui/
│       ├── Button.tsx
│       ├── FormInput.tsx
│       ├── Select.tsx
│       ├── TextArea.tsx
│       ├── SettingsCard.tsx
│       ├── StatCard.tsx
│       ├── StatusBadge.tsx
│       └── ToastContainer.tsx
├── lib/
│   ├── db/index.ts                  # Typed JSON store (swap for Prisma)
│   ├── types/index.ts               # All TypeScript interfaces
│   └── modules/
│       ├── safe-logger.ts           # Secret-redacting logger
│       ├── settings-service.ts      # DB-backed settings, masking
│       ├── lead-normalizer.ts       # Facebook / website / manual → LeadData
│       ├── lead-validator.ts        # Required field + format validation
│       ├── duplicate-checker.ts     # Phone + email dedup, 30-day window
│       ├── routing-engine.ts        # Priority-ordered rule matching
│       ├── arbox-client.ts          # Configurable HTTP client (TODOs marked)
│       ├── sheets-logger.ts         # Optional Google Sheets audit log
│       └── lead-processor.ts        # 6-step pipeline orchestrator
├── prisma/schema.prisma             # Ready for when Prisma is available
└── dev.db.json                      # Auto-created on first run
```

---

## Lead Processing Pipeline

Every lead — regardless of source — goes through this exact sequence:

```
1. Normalize   → Facebook / website / manual → unified LeadData model
2. Validate    → name, phone (7-20 digits), email, source required
3. Deduplicate → phone OR email match in last 30 days → mark duplicate
4. Route       → evaluate active rules by priority → resolve Arbox branch ID
5. Send        → POST to Arbox API with configured credentials
6. Log         → Google Sheets audit row (non-blocking, skips if disabled)

Every step writes a LeadEventLog row. Nothing silently fails.
```

Status values: `pending → sent | failed | duplicate | invalid`

---

## Configuration (via /settings)

All credentials are stored server-side in the database. Nothing goes in browser storage.
Secrets are masked after saving.

### Step 1 — Arbox API (required to actually send leads)

| Field | Example |
|---|---|
| API Base URL | `https://api.arbox.me/v2` |
| Auth Type | Bearer Token |
| API Key / Token | `your-token-here` |
| Lead Create Endpoint | `/leads` |

⚠ **TODO fields in `arbox-client.ts`** — confirm exact field names after receiving docs:
- `first_name` / `last_name` (might be `firstName`, `fname`)
- `phone` (might be `phone_number`, `mobile`)
- `branch_id` (might be `location_id`, `account_id`, `club_id`)

### Step 2 — Add Branches (/settings/branches)

Add one row per Arbox branch:

| Name | Arbox Branch ID |
|---|---|
| Tel Aviv | 1042 |
| Jerusalem | 1087 |
| Haifa | 1103 |

### Step 3 — Add Routing Rules (/settings/routing)

Rules are evaluated highest-priority-first. First match wins.

| Priority | Field | Operator | Value | Branch |
|---|---|---|---|---|
| 30 | campaign_name | contains | Tel Aviv | Tel Aviv |
| 20 | city | equals | Jerusalem | Jerusalem |
| 10 | form_name | contains | Haifa | Haifa |

If no rule matches → first active branch is used as fallback.

### Step 4 — Facebook Webhook

1. Set Verify Token in `/settings` (any string, e.g. `arbox_2025`)
2. In Meta for Developers → Webhooks → set:
   - Callback URL: `https://yourdomain.com/api/webhooks/facebook`
   - Verify Token: same string
3. Optionally set App Secret for signature verification

### Step 5 — Website Form Webhook

Set Webhook Secret in `/settings`, then POST to:
```
POST https://yourdomain.com/api/webhooks/website
Headers: x-webhook-secret: <your-secret>
         Content-Type: application/json

Body example:
{
  "full_name": "Jane Smith",
  "phone": "+972501234567",
  "email": "jane@example.com",
  "city": "Tel Aviv",
  "campaign_name": "Summer 2025",
  "message": "Interested in membership"
}
```

### Step 6 — Google Sheets (optional)

1. Create Google Cloud project → enable Sheets API
2. Create service account → download JSON key
3. Share your spreadsheet with the service account email (Editor)
4. Fill credentials in `/settings` → Google Sheets section
5. Uncomment the client in `lib/modules/sheets-logger.ts`

---

## Testing

### Test the health endpoint
```bash
curl http://localhost:3000/api/health
```

### Submit a manual test lead (no auth needed)
```bash
curl -X POST http://localhost:3000/api/leads/manual \
  -H "Content-Type: application/json" \
  -d '{
    "fullName": "Test User",
    "phone": "+972501234567",
    "email": "test@example.com",
    "source": "manual",
    "campaignName": "Tel Aviv Summer",
    "city": "Tel Aviv"
  }'
```

### Test website webhook (with secret)
```bash
# First set webhookSecret in /settings, then:
curl -X POST http://localhost:3000/api/webhooks/website \
  -H "Content-Type: application/json" \
  -H "x-webhook-secret: your-secret-here" \
  -d '{
    "full_name": "Website Lead",
    "phone": "+972509999999",
    "email": "web@example.com",
    "city": "Haifa"
  }'
```

### Simulate Facebook webhook
```bash
curl -X POST http://localhost:3000/api/webhooks/facebook \
  -H "Content-Type: application/json" \
  -d '{
    "object": "page",
    "entry": [{
      "id": "PAGE_ID",
      "time": 1234567890,
      "changes": [{
        "field": "leadgen",
        "value": {
          "form_id": "FORM_ID",
          "leadgen_id": "LEAD_ID",
          "page_id": "PAGE_ID",
          "campaign_id": "CAMPAIGN_ID",
          "created_time": 1234567890,
          "field_data": [
            { "name": "full_name", "values": ["Facebook User"] },
            { "name": "phone_number", "values": ["+972501111111"] },
            { "name": "email", "values": ["fb@example.com"] },
            { "name": "city", "values": ["Jerusalem"] }
          ]
        }
      }]
    }]
  }'
```

### Test Arbox connection
```bash
curl -X POST http://localhost:3000/api/test/arbox
```

---

## Upgrading to Prisma (when network access allows)

The `lib/db/index.ts` file exports a `prisma` object with the same API shape as
`@prisma/client`. To switch to real Prisma:

```bash
npx prisma migrate dev --name init
```

Then in every file that imports `from '@/lib/db'`, change to:
```ts
import { prisma } from '@/lib/prisma/client'
```

The `prisma/schema.prisma` and `lib/prisma/client.ts` files are already written and ready.

---

## Deployment

### Vercel
```bash
npx vercel
# Set DATABASE_URL in Vercel environment variables
# For persistent storage on Vercel, use PlanetScale, Neon, or Turso instead of file DB
```

### VPS / Railway
```bash
npm run build
npm start
# Use PM2 for process management: pm2 start npm -- start
```

### Environment Variables
Only `DATABASE_URL` is required. Everything else is configured via `/settings`.

---

## Security Checklist

- [x] Secrets stored server-side only (never in localStorage or client response)
- [x] Secrets masked in UI after saving
- [x] Facebook webhook signature verification (X-Hub-Signature-256)
- [x] Website webhook secret header verification
- [x] All inputs sanitized through normalizer
- [x] Safe logger — never logs API keys or tokens
- [ ] TODO: Encrypt secrets at rest (AES-256-GCM with env key)
- [ ] TODO: Add rate limiting to webhook endpoints
- [ ] TODO: Add admin password protection to /settings

---

## What Needs Arbox API Docs

All unknown fields in `lib/modules/arbox-client.ts` are marked `// UNKNOWN` and `// TODO`.
Once you receive the Arbox API documentation, update:

1. Field names in `buildLeadPayload()` — currently using guesses
2. Auth header format if not Bearer Token
3. `ArboxSuccessResponse` and `ArboxErrorResponse` interfaces in `lib/types/index.ts`
4. The test connection endpoint path (currently tries `/health`)

Everything else is fully functional now.
