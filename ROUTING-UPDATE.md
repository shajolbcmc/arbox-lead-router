# Routing destination update

## What changed

Routing Rules can now select the complete Arbox destination for each matched lead:

- Branch / `location_id`
- Team member / `assignee_id`
- Lead source / `source_id`
- Initial status / `status_id`
- Campaign override
- Comment / notes

The staff lookup now uses:

```text
GET /users/allStaffMembers?location_id={location_id}&limit=500
```

The selector stores the staff member's real `user_id`. It never uses the branch `location_id` as `assignee_id`.

## Deployment

1. Back up the current project and database.
2. Replace the application source files with this version.
3. Keep the existing production environment variables and secrets. The downloadable package intentionally does not contain `.env`.
4. Install dependencies.
5. Generate the Prisma client and update the database:

```bash
npm install
npx prisma generate
npx prisma db push
```

6. Restart/redeploy the application.
7. Open **Settings → Arbox API → Fetch Arbox IDs** and confirm that team members show unique `user_id` values, with their location IDs shown separately.
8. Open **Settings → Routing Rules**, click **Refresh Arbox Options**, and edit each rule to select its branch, team member, source, and initial status.
9. Create one test lead for each rule and verify the Routing and Arbox Submission events on the lead detail screen.

Existing rules remain valid. Any unselected team member, source, or status continues to use the global default from Settings.
