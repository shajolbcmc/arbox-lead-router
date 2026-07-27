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
