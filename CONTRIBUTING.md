# Contributing to CEST Portal

This guide is for developers maintaining the CEST Portal for DOST Region VIII. The application supports operational records,
public tracking, user accounts, permissions, notifications, exports, and document storage, so changes should be small,
traceable, and security-aware.

## Before You Start

1. Check the current branch and working tree.

   ```bash
   git status --short
   ```

2. Install dependencies if needed.

   ```bash
   npm install
   ```

3. Copy `.env.example` to `.env` and fill only local/development values.

   ```powershell
   Copy-Item .env.example .env
   ```

4. Prepare the database.

   ```bash
   npm run db:generate
   npm run db:push
   npm run db:seed
   ```

5. Start the app.

   ```bash
   npm run dev
   ```

## Project Map

- `src/app` - App Router pages, layouts, loading states, errors, and API route handlers
- `src/app/(auth)` - Login and forgot-password pages
- `src/app/(dashboard)` - Authenticated workspaces
- `src/app/api` - Route handlers for data, auth, imports, exports, notifications, chat, tracker, and admin features
- `src/components` - Feature components and shared UI primitives
- `src/config` - Permissions and checklist template configuration
- `src/hooks` - Client hooks
- `src/lib` - Server/client utilities, data access, auth, security helpers, storage, exports, AI, notifications, and business logic
- `src/stores` - Zustand stores for chat/call client state
- `prisma` - Prisma schema, seed script, and seed helpers
- `public/import-templates` - CSV templates used by import dialogs and APIs

## Development Standards

### Security

- Validate incoming API payloads with existing Zod schemas or focused route-level validation.
- Authorize every protected route and mutation with existing permission helpers before touching data.
- Scope province-limited users with the same province-access patterns already used in the module.
- Use reauthentication checks for sensitive mutations when the surrounding module requires them.
- Log sensitive creates, updates, deletes, imports, exports, downloads, and admin changes with the existing audit helpers.
- Keep private Supabase file references private. Return controlled download URLs instead of raw private paths.
- Apply existing upload validation helpers for file size, MIME type, extension, and storage destination.
- Rate-limit public, auth, AI, upload, email, setup, and expensive routes through the existing rate-limit utilities.
- Never commit or paste real secrets, tokens, cookies, database URLs, SMTP passwords, API keys, or seed passwords.

If a secret is exposed, rotate it before reuse. Updating `.env.example` with placeholders is fine; committing a real `.env` is not.

### Authentication and Sessions

- Auth behavior is split across Auth.js/NextAuth configuration and custom flows for email codes, MFA,
  password reset, session tracking, and reauthentication.
- Treat auth changes as high risk. Test happy paths and failure paths.
- Preserve secure cache headers for auth and API responses.
- Do not weaken MFA, password reset, email-code, or session limits without explicit approval.

### Permissions

- Permission definitions live in `src/config/permissions.ts`.
- Permission catalog synchronization lives in `src/lib/permission-catalog.ts` and `prisma/seeds/permissions.ts`.
- After adding a permission, update the catalog, role mappings, UI guards, and server checks together.
- Seeded system roles are expected to remain stable unless the operations model changes.

### Database Changes

- Edit `prisma/schema.prisma` for schema changes.
- Run `npm run db:generate` after schema edits.
- Use `npm run db:push` for local/dev schema sync.
- Use transactions for multi-step writes that must succeed or fail together.
- Keep indexes aligned with new filters, dashboards, exports, and list pages.
- Do not use `db push` as a production migration strategy. Production changes should use checked-in Prisma migrations
  and `npx prisma migrate deploy` once migrations are adopted.
- The default seed requires strong `SEED_*_PASSWORD` values and refuses placeholder-looking passwords.
- The seed refuses production runs unless `ALLOW_PRODUCTION_SEED=true` is intentionally set for an approved procedure.

### API Routes

- Prefer shared helpers from `src/lib/api-route.ts`, `src/lib/api-response.ts`, `src/lib/mutation-security.ts`,
  `src/lib/rate-limit.ts`, `src/lib/file-security.ts`, and feature-specific data modules.
- Return consistent status codes and error messages.
- Keep mutation responses uncached.
- Invalidate relevant caches after writes.
- Preserve audit metadata for imports, exports, sensitive changes, and document downloads.

### Frontend

- Follow the existing dashboard style: dense, operational, responsive, and scan-friendly.
- Reuse shared UI components from `src/components/ui`.
- Use lucide-react icons where buttons need iconography.
- Keep pages accessible with clear labels, loading states, empty states, and error handling.
- Preserve the existing translation pattern through `src/lib/translations.ts` and `useTranslation`.
- Keep table, toolbar, filter, and dialog behavior consistent with neighboring modules.

### Imports and Exports

- Spreadsheet imports should use the shared parsing, sanitization, authorization, and logging helpers.
- Update `public/import-templates` when an import format changes.
- Exports should scope data to the current user's permissions and log the export.
- PDF/export routes may need function duration settings in `vercel.json`.

### Notifications, Email, and Cron

- Notification rules and templates are configurable; avoid hard-coding new operational behavior unless it belongs in seed defaults.
- Keep manual sends, retries, delivery logs, analytics, and scheduled checks permission-protected.
- Current scheduled paths are defined in `vercel.json`:
  - `/api/notifications/run`
  - `/api/notifications/quarterly-report/check`
  - `/api/cron/security-maintenance`
- Preserve `CRON_SECRET` checks for cron-style routes that require bearer authorization.

### AI Features

- Keep AI context limited to authorized CEST Portal data.
- Treat Gemini and Groq calls as optional integrations; routes should fail gracefully when keys are missing.
- Respect configured rate limits, token limits, image byte limits, and model settings.
- Do not send secrets, raw private storage paths, or unauthorized records to external AI services.

## Change Checklist

Before opening a PR or handing off a change:

- Run `npm run lint`.
- Run `npm run build` when the change touches routes, server code, config, Prisma, auth, exports, or shared components.
- Run `npm run db:generate` after Prisma schema changes.
- Update import templates when import columns change.
- Update README or this guide when setup, scripts, env vars, jobs, or module ownership changes.
- Manually test the affected page/API path with a role that has access and, when relevant, a role that should be denied.

## Commit and Review Notes

- Keep commits focused around one behavior or module.
- Mention schema, env, permission, cron, storage, or operational changes in the PR description.
- Include test evidence: lint/build output, affected routes tested, and any seed/database steps run.
- Call out any follow-up migration or production configuration step clearly.

## Local Troubleshooting

- If Prisma types are stale, run `npm run db:generate`.
- If seed fails, check `DATABASE_URL` and the required `SEED_*_PASSWORD` values.
- If emails fail, check `SMTP_*`, sender values, and provider restrictions.
- If AI routes return unavailable errors, check `GEMINI_API_KEY` or `GROQ_API_KEY`.
- If private files fail to load, check Supabase keys, bucket names, and stored file references.
- If rate limits feel inconsistent between machines, confirm whether Upstash Redis is configured or the route is using memory fallback.

## Ownership

This is proprietary software for DOST Region VIII. Keep production data, credentials, and operational procedures private.
