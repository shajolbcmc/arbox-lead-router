# Arbox Lead Router

This version adds complete per-rule Arbox destination routing while keeping the existing dashboard design.

## Routing Rules now select

- Target branch / `location_id`
- Target team member / `assignee_id`
- Lead source / `source_id`
- Initial lead status / `status_id`
- Optional campaign override
- Optional comment / notes

Team members are loaded from the documented staff endpoint:

```text
GET /users/allStaffMembers?location_id={location_id}&limit=500
```

The application uses each staff member's real `user_id` for `assignee_id`. It does not use the branch `location_id` as a user ID.

## Database update

After deploying the updated code, run:

```bash
npx prisma generate
npx prisma db push
```

For a migration-based deployment, apply the included migration:

```text
prisma/migrations/20260727_routing_destinations/migration.sql
```

The new fields are optional/defaulted, so existing routing rules continue to work and use global Arbox defaults where a destination selector is left empty.

## Facebook lead connection

Open **Settings → Facebook Connection**. Existing Facebook settings stay in the
database. Enter the Meta App ID and a Page or System User access token with access
to the client Page and its leads. Save the settings, then run **Test Connection**
and use **Load Forms** to select forms. A blank Form IDs field accepts live events
from any form on the configured Page.

In the Meta App, configure the displayed callback URL for the Page object using
the saved Verify Token and subscribe to `leadgen` at both the app and Page levels.
Send an actual test lead through the Meta Lead Ads Testing Tool and refresh
**Debug** to confirm delivery. Test Connection alone checks configuration and
read access.

**Import Existing Leads** previews a selected date range for saved forms.
Historical leads are saved to the dashboard without sending them to the external
Arbox account, Google Sheets, or email. Live leads continue through the existing
routing pipeline. New deliveries and imports share the same unique Facebook
lead ID. The database migration also identifies usable Facebook records captured
by the earlier webhook.

Deploy the Prisma migration before using this feature. The project's existing
Vercel build command applies pending migrations.
