# Arbox Fetch IDs Patch

Changed-files-only patch.

Adds a **Fetch Arbox IDs** button in Settings → Arbox API.

The button calls the connected Arbox account using the saved API settings and displays:

- Lead Statuses (`GET /statuses`)
- Lead Sources (`GET /sources`)
- Locations / Branches (`GET /locations`)
- Users / Team Members (`GET /users`)
- Lost Reasons (`GET /lostReasons`)
- Membership / Course Types (`GET /membershipTypes`)

Use the returned IDs for:

- Branch Manager → Arbox Location ID
- Default Source ID
- Default Status ID
- Default Assignee ID

No database migration required.
