# CEST Portal

CEST Portal is the internal monitoring, reporting, document workflow, and coordination system for DOST Region VIII.
It powers the authenticated operations dashboard used by staff and the public-facing QR/document tracking pages used by partners
and field users.

The system has grown beyond a project registry. It now brings project operations, checklists, budgets, fund utilization, reports,
notifications, announcements, chat, calls, public tracking, AI-assisted utilities, audit trails, and admin tooling into one
Next.js application.

## System Scope

### Operations Workspaces

- Dashboard with KPI summaries, announcements, filters, charts, and module shortcuts
- Project management with search, advanced filters, saved views, bulk actions, geo-tagging, inspections, notifications, imports,
  and exports
- Combined checklist workspace for project requirements, liquidation documents, donation documents, GIA evaluation forms,
  and acknowledgement letters
- Budget allocation and fund utilization monitoring
- Donation registry with secure document upload/download flows
- Logbook and DOST forms workspaces
- Reports workspace with province summaries, saved reports, and export endpoints
- Quarterly report entry and report generation for CEST, 4Ps, EPAHP, ELCAC, and custom reports

### Tracking and Field Workflows

- Public tracking pages at `/track` and `/track/[documentNo]`
- Public and authenticated scanning flows at `/scan`, `/tracker/scan`, and `/tracker/qr-scan`
- Tracker dashboard for registering, routing, scanning, exporting, printing, and reporting tracked documents
- QR template and tracker PDF generation
- Public logbook update tokens with configurable expiry
- Inspection reports and inspection photo analysis using a vision model

### Communication

- Announcements with attachments and in-app/email delivery hooks
- Notification rules, escalation settings, analytics, delivery logs, retries, manual sends, import/export, and scheduled checks
- Internal chat with conversations, attachments, media, pinned messages, reactions, forwarding, unread counts, preferences,
  presence, and link previews
- Jitsi meeting rooms and chat call overlays
- CEST AI assistant backed by authorized app context

### Security and Administration

- Credentials login, email verification codes, password reset, and MFA/TOTP
- Session tracking, activity history, profile export, heartbeat, avatar upload, and login analytics
- Role and permission management with system role seeding
- System settings, email templates, checklist templates, and cash program setup
- Audit logging for sensitive mutations, spreadsheet imports, and exports
- Security maintenance cron endpoint

## Tech Stack

- Framework: Next.js 16 App Router
- UI: React 19, TypeScript, Tailwind CSS, Radix UI, shadcn/ui-style components, lucide-react
- Database: PostgreSQL with Prisma 7
- Auth: Auth.js / NextAuth v5 beta with Prisma adapter, credentials, MFA, and email codes
- Storage: Supabase Storage for uploads, avatars, DOST forms, and private document references
- Maps: MapLibre GL, `react-map-gl`, and local Eastern Visayas GeoJSON
- State: Zustand for chat and call client state
- AI: Google Gemini for chat/summarization and Groq-compatible vision analysis for inspection photos
- Messaging: Nodemailer SMTP, in-app notifications, optional Upstash Redis rate limiting
- Documents: ExcelJS, jsPDF, jsPDF AutoTable, QR code generation, Puppeteer/Chromium rendering
- Meetings: Jitsi Meet

## App Shape

```text
src/
  app/            Routes, layouts, pages, route handlers, loading/error boundaries
  components/     Feature components and shared UI primitives
  config/         Permission and checklist template definitions
  hooks/          Client hooks
  lib/            Auth, data access, services, security helpers, exports, AI, storage
  stores/         Zustand client stores
prisma/
  schema.prisma   Database schema
  seed.ts         Permission, role, default user, and notification rule seed
  seeds/          Seed helpers
public/
  Static assets, sounds, GeoJSON, and import templates
```

Important route groups:

- Auth pages: `src/app/(auth)/...`
- Authenticated dashboard pages: `src/app/(dashboard)/...`
- API routes: `src/app/api/...`
- Public tracking/scanning: `src/app/track`, `src/app/scan`, `src/app/tracker/...`
- Meeting room: `src/app/meet/[roomId]`
- Maintenance and access-denied pages: `src/app/maintenance`, `src/app/403`

Root traffic is simple:

- Authenticated users are redirected to `/dashboard`
- Guests are redirected to `/login`

## Prerequisites

- Node.js 20+
- npm
- PostgreSQL database
- Supabase project for storage and client/service keys

Optional services for full production behavior:

- SMTP account for mail delivery
- Google Gemini API key for AI chat/summarization
- Groq API key for inspection photo analysis
- Upstash Redis for distributed rate limits
- External scheduler or Vercel Cron for notification/security jobs

## Local Setup

Install dependencies:

```bash
npm install
```

Copy the example environment file:

```powershell
Copy-Item .env.example .env
```

Fill in at least these values for the core app:

- `DATABASE_URL`
- `DIRECT_URL`
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `AUTH_SECRET`
- `SYSTEM_SETTINGS_ENCRYPTION_KEY`
- `MFA_SECRET_ENCRYPTION_KEY`
- `AUTH_URL`
- `NEXTAUTH_URL`
- `NEXT_PUBLIC_BASE_URL`

Storage buckets default to:

- `SUPABASE_DOST_FORMS_BUCKET=dost-forms`
- `SUPABASE_UPLOADS_BUCKET=uploads`

Set these when using optional modules:

- `SMTP_*` for email, announcements, notifications, email codes, password reset, and test mail
- `GEMINI_API_KEY` and related `GEMINI_CHAT_*` values for the AI assistant
- `GROQ_API_KEY` and `GROQ_VISION_*` values for inspection photo analysis
- `UPSTASH_REDIS_*` and `UPSTASH_RATE_LIMIT_*` for distributed rate limiting
- `CRON_SECRET` for scheduled routes
- `ALERT_EMAIL_*` for operational alert emails
- `PUBLIC_LOGBOOK_UPDATE_TOKEN_TTL_DAYS` for public tracker update links
- `PDF_CHROMIUM_SANDBOX_MODE` for PDF rendering host compatibility
- `SEED_*_PASSWORD` values before running the seed script

Seed passwords must be real local secrets with at least 14 characters. The seed refuses placeholder-looking passwords.

## Database Setup

```bash
npm run db:generate
npm run db:migrate:deploy
npm run db:seed
```

Notes:

- `npm run db:generate` regenerates the Prisma client.
- `npm run db:migrate:deploy` applies checked-in Prisma migrations to a clean database.
- `npm run db:seed` syncs system permissions/roles, default users, and default notification rules.
- The seed refuses to run in production unless `ALLOW_PRODUCTION_SEED=true` is explicitly set for an approved procedure.
- If an existing database was previously created with `prisma db push`, back it up and run `npm run db:migrate:baseline` once to mark the initial migration as already applied. Do not run the baseline command on an empty database.
- If `npm run db:migrate:status` reports migrations from the database that are not present locally, recover those exact migration folders before deploying. If they cannot be recovered, reconcile `_prisma_migrations` only through an approved DBA procedure after a backup.
- Use `npm run db:migrate:dev` when creating future schema changes during development.
- `npm run db:push` remains available only for local prototyping.

## Storage Setup

Create or update the required private Supabase Storage buckets after filling the Supabase environment variables:

```bash
npm run storage:setup
```

The setup script provisions these private buckets:

- `SUPABASE_DOST_FORMS_BUCKET` or `dost-forms`
- `SUPABASE_UPLOADS_BUCKET` or `uploads`
- `chat-uploads`

The application performs module-specific upload validation in the API routes and serves private files through authenticated download endpoints or signed URLs.

## Run the App

```bash
npm run dev
```

Open `http://localhost:3000`.

The included `dev` and `start` scripts bind to `localhost`, so the default setup is same-machine access.

## Docker Deployment

Production Docker packaging is included for MIS/cloud handoff:

```bash
cp .env.production.example .env.production
docker compose --env-file .env.production up -d --build
```

Fill `.env.production` with the final HTTPS domain, database, Supabase, auth, encryption, SMTP, and optional integration
values before building. See [DEPLOYMENT.md](DEPLOYMENT.md) for Cloudflare DNS/proxy, Cloudflare Tunnel, database
provisioning, and scheduled job notes.

## Available Scripts

- `npm run dev` - Start the development server on localhost
- `npm run build` - Build the production app
- `npm run start` - Start the production server on localhost
- `npm run lint` - Run ESLint over the repo
- `npm run verify` - Run lint and production build checks
- `npm run db:generate` - Generate the Prisma client
- `npm run db:push` - Push Prisma schema changes directly for local prototyping only
- `npm run db:migrate:dev` - Create/apply development migrations
- `npm run db:migrate:deploy` - Apply checked-in migrations
- `npm run db:migrate:status` - Show migration status
- `npm run db:migrate:baseline` - Mark the initial migration applied for an existing pre-migration database
- `npm run db:seed` - Seed roles, permissions, users, and notification rules
- `npm run db:studio` - Open Prisma Studio
- `npm run storage:setup` - Create/update required private Supabase Storage buckets
- `npm run cron:run` - Invoke configured cron endpoints with `CRON_SECRET`

## Imports and Templates

Spreadsheet import templates live in `public/import-templates/`. Current templates cover projects, users, announcements,
notification rules, tracker documents, checklists, logbook, budget allocation, fund utilization, donation registry,
reports analytics, and quarterly report modules.

## Scheduled Jobs

`vercel.json` currently configures these cron paths:

- `/api/notifications/run`
- `/api/notifications/quarterly-report/check`
- `/api/cron/security-maintenance`

Keep `CRON_SECRET` configured for scheduled endpoints that require bearer authorization.

For non-Vercel deployments, set `CRON_BASE_URL` to the deployed application URL and run:

```bash
npm run cron:run
```

Specific jobs can be invoked by name, for example:

```bash
npm run cron:run -- notifications
```

## Database Backups

The repository includes a GitHub Actions workflow for daily encrypted PostgreSQL exports:

- Workflow: `.github/workflows/database-backup.yml`
- Guide: `docs/DATABASE_BACKUPS.md`
- Required GitHub secrets: `SUPABASE_DB_URL` and `BACKUP_PASSWORD`

The workflow backs up the database only. Supabase Storage files need a separate backup procedure.

## Integration Notes

- Email delivery is implemented through `src/lib/email.ts` and `SMTP_*` variables.
- Supabase private storage references are normalized through storage helper utilities instead of exposing raw private paths directly.
- Map rendering uses MapLibre and local GeoJSON; directions can link to external maps without a Google Maps API key.
- Upstash Redis is optional. The app keeps free-tier-friendly defaults and can fall back to in-memory limits where supported.
- PDF routes use Puppeteer/Chromium and have function duration overrides in `vercel.json`.
- Security headers, API cache controls, image remote patterns, and PDF tracing exclusions live in `next.config.js`.

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md) before changing schema, auth, permissions, security-sensitive workflows,
imports/exports, notifications, storage, or production operations.

## License

Proprietary software for DOST Region VIII. Unauthorized distribution is prohibited.
