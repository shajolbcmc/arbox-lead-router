# Arbox Lead Router — English/Hebrew language switch changed files

This patch adds a Settings-page language switch for English and Hebrew.

## What changed

- Adds a small i18n layer:
  - `lib/i18n/translations.ts`
  - `lib/i18n/useI18n.ts`
- Adds Hebrew/English UI labels for:
  - Dashboard
  - Sidebar
  - Leads list
  - New Lead page
  - Lead detail page
  - Settings page
  - Branch Manager
  - Routing Rules
  - Status badges
- Adds `appLanguage` to settings storage.
- Adds RTL support for Hebrew in `app/globals.css`.

## How to use

1. Copy these files into your project, preserving folder paths.
2. Run locally:

```bash
pnpm run dev
```

3. Open:

```text
/settings
```

4. In **Language Settings**, select:

```text
English
עברית
```

5. Click **Save All Settings** to store the preference in the database.

## Database note

No Prisma schema migration is needed. The language is saved as a new key/value row in the existing `AppSetting` table:

```text
key: appLanguage
value: en | he
```

## Important

This patch is based on the uploaded `arboxgit.zip`. If your local project has newer files, compare before overwriting.


## Arbox Public API v3 Settings

Use these values in **Settings → Arbox API**:

```text
API Base URL: https://arboxserver.arboxapp.com/api/public/v3
Auth Type: API Key Header
Header Name: api-key
Lead Create Endpoint: /leads
```

The app tests the connection with:

```text
GET /statuses
```

The app creates leads with:

```text
POST /leads
```

Required Arbox lead fields are:

```text
first_name
phone
location_id
```

The Branch Manager "Arbox Location ID" is sent as `location_id`.
Use Arbox read endpoints to collect real IDs before sending production leads:

```text
GET /locations
GET /sources
GET /statuses
GET /users
GET /lostReasons
GET /membershipTypes
```
