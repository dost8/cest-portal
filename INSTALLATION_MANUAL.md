# CEST Portal

## Installation Manual

**Prepared for:** Developers, evaluators, system administrators, and instructors

---

## Table of Contents

1. [Introduction](#1-introduction)
2. [Technology Stack Overview](#2-technology-stack-overview)
3. [Prerequisites](#3-prerequisites)
4. [Project Setup](#4-project-setup)
5. [Environment Configuration](#5-environment-configuration)
6. [Database Setup](#6-database-setup)
7. [Authentication and Security Configuration](#7-authentication-and-security-configuration)
8. [Storage Setup](#8-storage-setup)
9. [AI Integration Setup](#9-ai-integration-setup)
10. [Maps and Local Geospatial Assets](#10-maps-and-local-geospatial-assets)
11. [Running the Application Locally](#11-running-the-application-locally)
12. [Docker Installation and Execution](#12-docker-installation-and-execution)
13. [Vercel and Production Deployment Notes](#13-vercel-and-production-deployment-notes)
14. [File and Folder Structure](#14-file-and-folder-structure)
15. [Verification Checklist](#15-verification-checklist)
16. [Troubleshooting](#16-troubleshooting)
17. [Maintenance Notes](#17-maintenance-notes)
18. [Conclusion](#18-conclusion)

---

## 1. Introduction

### 1.1 Purpose of this Manual

This Installation Manual explains how to install, configure, run, and deploy the CEST Portal. It is based on the actual repository files, including `README.md`, `DEPLOYMENT.md`, `package.json`, `.env.example`, `.env.production.example`, `Dockerfile`, `docker-compose.yml`, `docker-compose.cloudflare.yml`, `next.config.js`, `prisma.config.ts`, `vercel.json`, the Prisma schema, and the application source code.

### 1.2 Intended Readers

This document is intended for:

| Reader | Responsibility |
| --- | --- |
| Developers | Install dependencies, run the application locally, inspect code, and implement changes. |
| Evaluators and instructors | Reproduce the application environment for review or capstone evaluation. |
| System administrators | Configure environment variables, databases, storage, email, AI, Docker, and production deployment. |
| Deployment maintainers | Prepare Vercel, Docker, or standalone Next.js production environments. |

### 1.3 Scope of Installation

This manual covers:

1. Local development setup.
2. Environment variable configuration.
3. PostgreSQL and Prisma setup.
4. Authentication and email configuration.
5. Supabase Storage configuration.
6. AI service configuration.
7. Map asset requirements.
8. Local run commands.
9. Docker execution.
10. Vercel and production deployment notes.
11. Troubleshooting and maintenance.

---

## 2. Technology Stack Overview

The following technologies are confirmed by the repository files:

| Area | Confirmed Technology |
| --- | --- |
| Application framework | Next.js `^16.2.6` with App Router |
| Frontend | React `^19.2.4`, React DOM `^19.2.4`, TypeScript |
| Styling | Tailwind CSS, class-variance-authority, clsx, tailwind-merge, tailwindcss-animate |
| UI components | Radix UI packages, shadcn/ui-style component structure, lucide-react icons |
| Backend | Next.js route handlers under `src/app/api` |
| Database | PostgreSQL |
| ORM | Prisma Client `^7.8.0`, Prisma CLI `^7.7.0`, `@prisma/adapter-pg` |
| Authentication | Auth.js / NextAuth `^5.0.0-beta.30`, Prisma adapter, credentials provider |
| MFA and tokens | TOTP through `otpauth`, password hashing through `bcryptjs`, token hashing through Node crypto |
| Storage | Supabase JavaScript client and Supabase Storage |
| State management | Zustand |
| Forms and validation | React Hook Form and Zod |
| Maps | MapLibre GL, react-map-gl, local GeoJSON file |
| Charts | Recharts |
| Documents and exports | ExcelJS, jsPDF, jsPDF AutoTable, QR code libraries, Puppeteer Core, `@sparticuz/chromium` |
| Email | Nodemailer SMTP |
| AI | Google Generative AI package for Gemini; Groq-compatible vision API through OpenAI-style HTTP endpoint |
| Meetings | Jitsi Meet integration and optional Metered TURN configuration |
| Rate limiting | Upstash Redis and `@upstash/ratelimit` |
| Deployment | Docker, Docker Compose, Vercel configuration, Next.js standalone output |
| Package manager | npm |

---

## 3. Prerequisites

### 3.1 Required Software

The repository documentation identifies the following prerequisites:

| Requirement | Notes |
| --- | --- |
| Node.js | `README.md` specifies Node.js 20 or later. The Dockerfile uses Node `22-bookworm-slim`. |
| npm | The project uses npm scripts and includes `package-lock.json`. |
| PostgreSQL | Required for Prisma and application data. |
| Supabase project | Required for configured Supabase Storage functionality. |
| Git | Required to clone or obtain the source code from a repository. |

### 3.2 Optional or Deployment-Specific Software

| Requirement | Use Case |
| --- | --- |
| Docker and Docker Compose | Required for containerized deployment using the included Docker files. |
| Vercel account and CLI | Useful for Vercel deployment, although the repository primarily provides `vercel.json`. |
| SMTP account | Required for email workflows such as password reset, login codes, alerts, and notifications. |
| Gemini API key | Required for the AI chatbot and chat summarization features. |
| Groq API key | Required for inspection photo vision analysis. |
| Upstash Redis REST credentials | Required for Redis-backed rate limiting where configured. |
| External scheduler | Required for Docker deployments that need scheduled cron endpoints. Vercel cron is configured through `vercel.json`. |

### 3.3 Chromium and PDF Considerations

The project uses `puppeteer-core` and `@sparticuz/chromium` for server-side PDF or document rendering routes. The Dockerfile installs font and runtime packages needed by Chromium, including `fontconfig` and `fonts-liberation`.

The following environment variables are relevant:

| Variable | Purpose |
| --- | --- |
| `PDF_CHROMIUM_SANDBOX_MODE` | Controls Chromium sandbox behavior. Examples use `auto` locally and `disabled` in production Docker. |
| `CHROME_PATH` | Optional source-code-supported override for Chromium path. This detail is not explicitly defined in the current project files. |

---

## 4. Project Setup

### 4.1 Obtain the Source Code

Clone or copy the project source code to the target machine. If cloning from a Git repository, use the repository URL supplied by the project owner:

```powershell
git clone https://github.com/cestnco/cest-portal.git
cd cest-portal
```

If the source code has already been provided locally, open a terminal in the project directory:

```powershell
cd "c:\Users\Your_Name\cest-portal"
```

### 4.2 Install Dependencies

Install npm dependencies:

```powershell
npm install
```

The `postinstall` script runs Prisma generation automatically:

```json
"postinstall": "prisma generate"
```

If dependency installation completes but Prisma generation fails because the environment is not configured yet, complete the environment and database sections below, then run Prisma generation manually.

---

## 5. Environment Configuration

### 5.1 Environment Files

The repository provides:

| File | Purpose |
| --- | --- |
| `.env.example` | Local development environment template. |
| `.env.production.example` | Production and Docker-oriented environment template. |
| `.env` | Local environment file. This file may contain real secrets and should not be committed. |

For local development, copy the example file:

```powershell
Copy-Item .env.example .env
```

For production Docker deployment:

```powershell
Copy-Item .env.production.example .env.production
```

Then edit the copied file and provide real values.

### 5.2 Environment Variable Reference

The following table combines variables explicitly listed in the environment example files and variables referenced in the source code. Required or optional status is inferred from usage where possible.

| Variable | Purpose | Required or Optional | Example Format |
| --- | --- | --- | --- |
| `DATABASE_URL` | Primary PostgreSQL connection URL used by Prisma and the application. | Required | `postgresql://user:password@host:5432/database?schema=public` |
| `DIRECT_URL` | Direct PostgreSQL URL used by Prisma configuration when available. | Optional but recommended | `postgresql://user:password@host:5432/database?schema=public` |
| `SHADOW_DATABASE_URL` | Optional shadow database URL for Prisma migration diff and development workflows. | Optional but recommended for migration verification | `postgresql://user:password@host:5432/shadow_database?schema=public` |
| `DATABASE_POOL_MAX` | PostgreSQL pool maximum used in production example. | Optional | `5` |
| `DATABASE_CONNECTION_TIMEOUT_MS` | PostgreSQL connection timeout. | Optional | `15000` |
| `DATABASE_IDLE_TIMEOUT_MS` | PostgreSQL idle timeout. | Optional | `30000` |
| `DATABASE_MAX_LIFETIME_SECONDS` | Maximum database connection lifetime. | Optional | `600` |
| `SUPABASE_DB_URL` | PostgreSQL URL used by the GitHub Actions database backup workflow. | Required for automated database backups | `postgresql://user:password@host:5432/database?schema=public` |
| `BACKUP_PASSWORD` | Password used to encrypt database backup artifacts. | Required for automated database backups | Strong random secret |
| `NEXT_PUBLIC_SUPABASE_URL` | Public Supabase project URL for client and server storage access. | Required for storage features | `https://project-ref.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public Supabase anon key. | Required for Supabase client usage | Supabase anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service role key used for privileged storage operations. | Required for server-side storage management | Supabase service role key |
| `SUPABASE_DOST_FORMS_BUCKET` | Supabase Storage bucket for DOST forms. | Optional; defaults to `dost-forms` where implemented | `dost-forms` |
| `SUPABASE_UPLOADS_BUCKET` | Supabase Storage bucket for general uploads. | Optional; defaults to `uploads` where implemented | `uploads` |
| `AUTH_SECRET` | Auth.js secret used for token/session security. | Required | Strong random secret |
| `NEXTAUTH_SECRET` | Legacy/compatibility secret referenced by source code. | Optional if `AUTH_SECRET` is used, but may be required in some deployments | Strong random secret |
| `AUTH_URL` | Auth.js canonical application URL. | Required for authentication callbacks in deployment | `http://localhost:3000` |
| `NEXTAUTH_URL` | NextAuth canonical application URL. | Required for compatibility and callbacks | `http://localhost:3000` |
| `NEXT_PUBLIC_BASE_URL` | Public base URL used by client-side and generated links. | Required | `http://localhost:3000` |
| `SYSTEM_SETTINGS_ENCRYPTION_KEY` | Encryption key for sensitive system settings. | Required when encrypted settings are used | Strong random key |
| `MFA_SECRET_ENCRYPTION_KEY` | Encryption key for MFA secrets. | Required when MFA is used | Strong random key |
| `CORS_ALLOWED_ORIGINS` | Comma-separated origins allowed by API CORS handling. | Optional but recommended | `http://localhost:3000,http://127.0.0.1:3000` |
| `SMTP_HOST` | SMTP server host. | Required for email features | `smtp.gmail.com` |
| `SMTP_PORT` | SMTP server port. | Required for email features | `587` |
| `SMTP_SECURE` | Whether SMTP uses implicit TLS. | Required for email features | `false` |
| `SMTP_USER` | SMTP username. | Required for email features | Email account |
| `SMTP_PASS` | SMTP password or app password. | Required for email features | Provider app password |
| `SMTP_FROM` | Default sender address. | Required for email features | `noreply@example.gov.ph` |
| `ALERT_EMAIL_TO` | Recipient for alert email workflows. | Optional | `admin@example.gov.ph` |
| `ALERT_EMAIL_FROM` | Sender for alert email workflows. | Optional | `alerts@example.gov.ph` |
| `ALERT_COOLDOWN_MS` | Alert cooldown interval. | Optional | `900000` |
| `ALERT_TIME_ZONE` | Source-code-supported alert timezone setting. | Optional | `Asia/Manila` |
| `GEMINI_API_KEY` | Google Gemini API key for chatbot and summaries. | Required for AI chat features | API key |
| `GEMINI_CHAT_MODEL` | Gemini model name. | Optional; example provided | `gemini-2.5-flash-lite` |
| `AI_CHAT_MAX_HISTORY_MESSAGES` | Maximum chatbot history messages. | Optional | `8` |
| `AI_CHAT_MAX_OUTPUT_TOKENS` | Maximum chatbot output tokens. | Optional | `700` |
| `AI_CHAT_TEMPERATURE` | Gemini response temperature. | Optional | `0.3` |
| `AI_CHAT_RATE_LIMIT_PER_MINUTE` | AI chat rate limit. | Optional | `12` |
| `GROQ_API_KEY` | Groq API key for vision analysis. | Required for inspection image analysis | API key |
| `GROQ_VISION_MODEL` | Vision model name. | Optional; example provided | `meta-llama/llama-4-scout-17b-16e-instruct` |
| `GROQ_VISION_MAX_OUTPUT_TOKENS` | Vision response token limit. | Optional | `320` |
| `GROQ_VISION_RATE_LIMIT_PER_15_MINUTES` | Vision analysis rate limit. | Optional | `4` |
| `GROQ_VISION_MAX_IMAGE_BYTES` | Maximum image size for vision analysis. | Optional | `3145728` |
| `UPSTASH_REDIS_REST_URL` | Upstash Redis REST URL for rate limiting. | Optional but required for Redis-backed rate limiting | Upstash REST URL |
| `UPSTASH_REDIS_REST_TOKEN` | Upstash Redis REST token. | Optional but required for Redis-backed rate limiting | Upstash REST token |
| `UPSTASH_RATE_LIMIT_REDIS_NAMESPACES` | Comma-separated rate-limit namespaces. | Optional | `auth_login,auth_pin,...` |
| `UPSTASH_RATE_LIMIT_ANALYTICS` | Enables or disables analytics setting in example file. | Optional | `false` |
| `MAX_ACTIVE_SESSIONS_PER_USER` | Maximum active sessions per user. | Optional | `10` |
| `PUBLIC_LOGBOOK_UPDATE_TOKEN_TTL_DAYS` | Public logbook/tracker update token lifetime. | Optional | `14` |
| `ALLOW_LEGACY_PUBLIC_LOGBOOK_TOKENS` | Allows legacy public logbook update tokens. | Optional | `false` |
| `PDF_CHROMIUM_SANDBOX_MODE` | Controls Chromium sandbox mode for PDF rendering. | Optional | `auto` or `disabled` |
| `CRON_SECRET` | Bearer secret for protected cron endpoints. | Required for scheduled endpoint protection | Strong random secret |
| `CRON_BASE_URL` | Base URL used by the external cron helper script. | Optional for Vercel; required for `npm run cron:run` | `http://localhost:3000` or production HTTPS URL |
| `HEALTH_CHECK_SECRET` | Secret for health-check endpoint where configured. | Optional, production example | Strong random secret |
| `NODE_ENV` | Node environment. | Required by runtime convention | `development` or `production` |
| `VERCEL_PREVIEW_FEEDBACK_ENABLED` | Vercel preview feedback toggle used by config/build args. | Optional | `0` |
| `NEXT_PUBLIC_JITSI_DOMAIN` | Jitsi Meet domain used by meeting integration. | Optional; example provided | `meet.jit.si` |
| `METERED_API_KEY` | Optional Metered API key for TURN server configuration. | Optional | Metered API key |
| `SEED_ADMIN_PASSWORD` | Seed password for the admin account. | Required when running seed | Strong non-placeholder password |
| `SEED_RPMO_PASSWORD` | Seed password for the RPMO account. | Required when running seed | Strong non-placeholder password |
| `SEED_COORDINATOR_PASSWORD` | Seed password for coordinator account. | Required when running seed | Strong non-placeholder password |
| `SEED_DATA_MANAGER_PASSWORD` | Seed password for seeded data manager accounts. | Required when running seed | Strong non-placeholder password |
| `ALLOW_PRODUCTION_SEED` | Allows seed execution in production. | Required only for intentional production seeding | `true` |
| `ALLOW_RUNTIME_MIGRATIONS` | Source-code-supported flag for runtime migrations. | Optional | This detail is not explicitly defined in the current project files. |
| `CSP_REPORT_ONLY` | Source-code-supported CSP report-only flag. | Optional | `true` or `false` |
| `ENABLE_CSP_REPORT_ONLY` | Source-code-supported CSP report-only flag. | Optional | `true` or `false` |
| `CHROME_PATH` | Optional Chromium executable path override. | Optional | This detail is not explicitly defined in the current project files. |
| `LOCALAPPDATA` | Windows local application data path used by development Chromium path detection. | Optional, usually platform-provided | Windows local app data path |
| `AWS_EXECUTION_ENV` | Runtime detection for AWS-hosted Chromium launch behavior. | Optional, usually platform-provided | AWS runtime value |
| `AWS_LAMBDA_FUNCTION_NAME` | Runtime detection for AWS Lambda Chromium launch behavior. | Optional, usually platform-provided | AWS Lambda function name |
| `LD_LIBRARY_PATH` | Linux library path used by Chromium launch behavior in server environments. | Optional, usually platform-provided | Linux library path |
| `VERCEL` | Runtime detection for Vercel-hosted Chromium launch behavior. | Optional, usually platform-provided | `1` |
| `PRISMA_LOG_ERRORS` | Source-code-supported Prisma error logging toggle. | Optional | `true` or `false` |
| `TZ` | Timezone setting referenced by runtime context. | Optional | `Asia/Manila` |
| `APP_PORT` | Docker Compose host port mapping. | Optional, production example | `3000` |
| `CLOUDFLARE_TUNNEL_TOKEN` | Cloudflare tunnel token for optional Cloudflare Compose file. | Optional | Cloudflare tunnel token |

### 5.3 Secrets Handling

Do not commit `.env`, `.env.production`, database passwords, Supabase service role keys, SMTP passwords, API keys, or encryption secrets. Use deployment platform secret management for production values.

### 5.4 System Settings Overrides

The application also stores system settings in the database. Some environment-backed values may be overridden or supplemented by database settings, including platform maintenance mode, login PIN behavior, SMTP settings, AI settings, email templates, checklist templates, signatory settings, notification settings, and quarterly report configuration.

---

## 6. Database Setup

### 6.1 Database Engine

The application uses PostgreSQL. Configure a PostgreSQL database and update `DATABASE_URL` in `.env`.

### 6.2 Prisma Schema Location

The Prisma schema is located at:

```text
prisma/schema.prisma
```

The Prisma configuration file is:

```text
prisma.config.ts
```

The Prisma config uses `DIRECT_URL` when present and falls back to `DATABASE_URL`.

### 6.3 Generate Prisma Client

Run:

```powershell
npm run db:generate
```

This executes:

```powershell
npx prisma generate
```

### 6.4 Create or Update Database Tables

The repository now includes an initial checked-in Prisma migration under:

```text
prisma/migrations/20260517043700_init/migration.sql
```

For a clean database, apply checked-in migrations with:

```powershell
npm run db:migrate:deploy
```

This executes:

```powershell
npx prisma migrate deploy
```

For development schema changes, create and apply migrations with:

```powershell
npm run db:migrate:dev -- --name <migration-name>
```

For an existing database that was already created with `prisma db push` before migrations were introduced, back up the database and mark the initial migration as applied one time:

```powershell
npm run db:migrate:baseline
```

Do not run the baseline command on an empty database. `npm run db:push` remains available only for local prototyping and should not be used as the normal production schema-change workflow.

If `npm run db:migrate:status` reports migrations from the database that are not present locally, recover those exact migration folders before deploying. If the original migration files cannot be recovered, reconcile the `_prisma_migrations` table only through an approved database-administration procedure after a verified backup.

### 6.5 Seed the Database

The repository includes:

```text
prisma/seed.ts
```

Run:

```powershell
npm run db:seed
```

The seed script creates baseline permissions, roles, users, system settings, notification rules, report settings, and related setup data. The seed script requires seed password variables in the environment. Passwords must be non-placeholder values and at least 14 characters long.

Seeded accounts include:

| Account | Role | Required Seed Password Variable |
| --- | --- | --- |
| `admin@dost8.gov.ph` | `ADMIN` | `SEED_ADMIN_PASSWORD` |
| `rpmo@dost8.gov.ph` | `RPMO` | `SEED_RPMO_PASSWORD` |
| `coordinator@dost8.gov.ph` | `COORDINATOR` | `SEED_COORDINATOR_PASSWORD` |
| Provincial data manager accounts | `DATA_MANAGER` | `SEED_DATA_MANAGER_PASSWORD` |

For production seeding, the seed script requires:

```powershell
$env:ALLOW_PRODUCTION_SEED="true"
npm run db:seed
```

Only run production seed operations intentionally.

### 6.6 Database Studio

For local inspection, run:

```powershell
npm run db:studio
```

This opens Prisma Studio for database browsing.

---

## 7. Authentication and Security Configuration

### 7.1 Auth.js / NextAuth Requirements

The project uses Auth.js / NextAuth v5 beta with the Prisma adapter and credentials provider. The following environment values are central to authentication:

| Variable | Purpose |
| --- | --- |
| `AUTH_SECRET` | Main authentication secret. |
| `AUTH_URL` | Auth.js canonical URL. |
| `NEXTAUTH_URL` | NextAuth compatibility URL. |
| `NEXTAUTH_SECRET` | Compatibility secret referenced by source code. |
| `NEXT_PUBLIC_BASE_URL` | Used for application links and client-facing base URL. |

### 7.2 Credentials Login

Credentials login requires seeded or manually created users with hashed passwords in the database. Password hashing uses `bcryptjs`.

Project-leader portal sign-in is blocked by current authentication logic. Project-leader records are retained as project contacts rather than ordinary active portal accounts.

### 7.3 MFA/TOTP

MFA uses time-based one-time password behavior through `otpauth`. MFA secrets require:

| Variable | Purpose |
| --- | --- |
| `MFA_SECRET_ENCRYPTION_KEY` | Encrypts stored MFA secrets. |

Privileged users may be required to enable MFA before continuing to protected administrative workflows.

### 7.4 Email Codes and Password Reset

The codebase implements:

1. Login email-code challenge controlled by the `LOGIN_PIN_ENABLED` system setting.
2. Password reset email workflow.

These workflows require working SMTP configuration:

| Variable | Purpose |
| --- | --- |
| `SMTP_HOST` | SMTP host. |
| `SMTP_PORT` | SMTP port. |
| `SMTP_SECURE` | TLS mode. |
| `SMTP_USER` | SMTP username. |
| `SMTP_PASS` | SMTP password or app password. |
| `SMTP_FROM` | Sender address. |

### 7.5 Session and Security Settings

Relevant variables and behavior:

| Setting | Purpose |
| --- | --- |
| `MAX_ACTIVE_SESSIONS_PER_USER` | Controls maximum active sessions per user. |
| `SYSTEM_SETTINGS_ENCRYPTION_KEY` | Protects encrypted system settings. |
| `CORS_ALLOWED_ORIGINS` | Restricts cross-origin API access. |
| `CRON_SECRET` | Protects cron endpoints. |
| `HEALTH_CHECK_SECRET` | Protects health check behavior where configured. |
| `PLATFORM_MAINTENANCE_MODE` | Database-backed platform setting for maintenance mode. |
| `LOGIN_PIN_ENABLED` | Database-backed platform setting for login email codes. |

The middleware/proxy layer implements route protection, rate limiting, CORS handling, request body limits, and security headers.

---

## 8. Storage Setup

### 8.1 Supabase Configuration

Supabase Storage is used for documents, forms, images, avatars, attachments, and related file operations.

Configure:

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon key. |
| `SUPABASE_SERVICE_ROLE_KEY` | Service role key for privileged server-side storage operations. |
| `SUPABASE_DOST_FORMS_BUCKET` | Bucket for DOST forms, defaulting to `dost-forms` where implemented. |
| `SUPABASE_UPLOADS_BUCKET` | Bucket for general uploads, defaulting to `uploads` where implemented. |

### 8.2 Confirmed Buckets and Object Paths

The source code references these storage areas:

| Bucket or Default | Confirmed Use |
| --- | --- |
| `dost-forms` or `SUPABASE_DOST_FORMS_BUCKET` | DOST form file storage. |
| `uploads` or `SUPABASE_UPLOADS_BUCKET` | General uploads, avatars, inspections, logbook attachments, donation documents, and checklist documents. |
| `chat-uploads` | Chat attachments and announcement attachments. |

Confirmed object path patterns include:

| Path Pattern | Use |
| --- | --- |
| `avatars/...` | Profile avatars. |
| `inspections/...` | Inspection photos. |
| `logbook/...` | Logbook attachments. |
| `donation-documents/...` | Donation document uploads. |
| `doc-checklist/...` | Checklist document uploads. |
| `chat-attachments/{userId}/...` | Chat attachments. |
| `announcements/{userId}/...` | Announcement attachments. |

Bucket creation is supported by the repository's storage setup script. The application expects these buckets to remain private and to be accessed through server-side service-role operations, authenticated download endpoints, or signed URLs.

### 8.3 Storage Provisioning Command

The repository includes a Supabase Storage setup script:

```powershell
npm run storage:setup
```

The script creates or updates the required buckets as private buckets:

| Bucket | Source |
| --- | --- |
| `dost-forms` | Default value for `SUPABASE_DOST_FORMS_BUCKET`. |
| `uploads` | Default value for `SUPABASE_UPLOADS_BUCKET`. |
| `chat-uploads` | Hardcoded bucket for chat and announcement attachments. |

The buckets should remain private. The application uses server-side Supabase service-role operations and authenticated download endpoints or signed URLs. Module-specific file type validation is implemented in the application API routes rather than as bucket-wide MIME restrictions.

---

## 9. AI Integration Setup

### 9.1 Gemini Chat and Summarization

The project uses the Google Generative AI package for:

1. CEST AI chatbot responses.
2. Chat conversation summaries.

Configure:

| Variable | Purpose |
| --- | --- |
| `GEMINI_API_KEY` | Required API key for Gemini requests. |
| `GEMINI_CHAT_MODEL` | Gemini model name. |
| `AI_CHAT_MAX_HISTORY_MESSAGES` | Chat history limit. |
| `AI_CHAT_MAX_OUTPUT_TOKENS` | Output token limit. |
| `AI_CHAT_TEMPERATURE` | Response temperature. |
| `AI_CHAT_RATE_LIMIT_PER_MINUTE` | AI chat rate limit. |

### 9.2 Groq-Compatible Vision Analysis

The inspection-photo analysis route uses a Groq-compatible OpenAI-style endpoint. Configure:

| Variable | Purpose |
| --- | --- |
| `GROQ_API_KEY` | Required for vision analysis. |
| `GROQ_VISION_MODEL` | Vision model name. |
| `GROQ_VISION_MAX_OUTPUT_TOKENS` | Maximum response size. |
| `GROQ_VISION_RATE_LIMIT_PER_15_MINUTES` | Vision rate limit. |
| `GROQ_VISION_MAX_IMAGE_BYTES` | Maximum image upload size for analysis. |

If AI keys are not configured, AI-dependent features will fail or return configuration errors, while the rest of the portal can still operate if its dependencies are configured.

---

## 10. Maps and Local Geospatial Assets

### 10.1 Map Libraries

The project uses:

| Library | Purpose |
| --- | --- |
| `maplibre-gl` | Map rendering. |
| `react-map-gl` | React map integration. |

### 10.2 Local GeoJSON

The repository includes a local GeoJSON file:

```text
public/eastern-visayas.geojson
```

This file supports regional map boundary rendering.

### 10.3 Tile and Style Requirements

The map implementation includes layer and style behavior in the source code. A separate external map provider environment variable is not explicitly defined in the current project files.

Reverse geocoding behavior references Nominatim in the source code. Network access to the geocoding service is required for that workflow.

---

## 11. Running the Application Locally

### 11.1 Available npm Scripts

The following scripts are defined in `package.json`:

| Script | Command | Purpose |
| --- | --- | --- |
| `dev` | `next dev -H localhost` | Starts the local Next.js development server. |
| `build` | `next build` | Builds the application for production. |
| `postinstall` | `prisma generate` | Generates Prisma Client after dependency installation. |
| `start` | `next start -H localhost` | Starts the built Next.js app through `next start`. |
| `lint` | `eslint .` | Runs ESLint. |
| `verify` | `npm run lint && npm run build` | Runs lint and production build verification. |
| `db:generate` | `npx prisma generate` | Generates Prisma Client. |
| `db:push` | `npx prisma db push` | Pushes the Prisma schema directly for local prototyping only. |
| `db:migrate:dev` | `npx prisma migrate dev` | Creates and applies development migrations. |
| `db:migrate:deploy` | `npx prisma migrate deploy` | Applies checked-in migrations to the target database. |
| `db:migrate:status` | `npx prisma migrate status` | Displays migration status. |
| `db:migrate:baseline` | `npx prisma migrate resolve --applied 20260517043700_init` | Marks the initial migration applied for an existing pre-migration database. |
| `db:seed` | `npx tsx prisma/seed.ts` | Runs the seed script. |
| `db:studio` | `npx prisma studio` | Opens Prisma Studio. |
| `storage:setup` | `npx tsx scripts/setup-supabase-storage.ts` | Creates or updates required private Supabase Storage buckets. |
| `cron:run` | `npx tsx scripts/run-cron-jobs.ts` | Invokes configured cron endpoints using `CRON_SECRET`. |

### 11.2 Local Development Procedure

1. Install dependencies:

```powershell
npm install
```

2. Create the local environment file:

```powershell
Copy-Item .env.example .env
```

3. Edit `.env` and provide required values.

4. Generate Prisma Client:

```powershell
npm run db:generate
```

5. Apply checked-in migrations to PostgreSQL:

```powershell
npm run db:migrate:deploy
```

6. Create or update required Supabase Storage buckets:

```powershell
npm run storage:setup
```

7. Seed baseline data:

```powershell
npm run db:seed
```

8. Start the development server:

```powershell
npm run dev
```

9. Open the conventional local URL documented in the repository:

```text
http://localhost:3000
```

### 11.3 Production Build and Start

Build the application:

```powershell
npm run build
```

Start through the package script:

```powershell
npm run start
```

The project also enables Next.js standalone output in `next.config.js`. In standalone deployments, the generated server is placed under `.next/standalone`; Docker copies and runs the generated `server.js`.

---

## 12. Docker Installation and Execution

### 12.1 Docker Files

The repository includes:

| File | Purpose |
| --- | --- |
| `Dockerfile` | Multi-stage production image using Node `22-bookworm-slim`. |
| `docker-compose.yml` | Runs the portal and a `prisma-tools` profile container. |
| `docker-compose.cloudflare.yml` | Adds an optional Cloudflare tunnel sidecar. |

### 12.2 Docker Image Behavior

The Dockerfile:

1. Installs production and build dependencies.
2. Runs `npm ci --no-audit --no-fund`.
3. Generates Prisma Client during dependency installation.
4. Runs `npm run build`.
5. Uses Next.js standalone output.
6. Copies static assets, public files, and Prisma files.
7. Exposes port `3000`.
8. Starts the app with `dumb-init node server.js`.
9. Defines a health check against `http://127.0.0.1:3000/`.

### 12.3 Docker Build Arguments

The Dockerfile and Compose file pass these build arguments:

| Build Argument | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Public Supabase URL available at build time. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public Supabase anon key available at build time. |
| `NEXT_PUBLIC_BASE_URL` | Public base URL. |
| `NEXT_PUBLIC_JITSI_DOMAIN` | Public Jitsi domain. |
| `VERCEL_PREVIEW_FEEDBACK_ENABLED` | Preview feedback setting. |

### 12.4 Docker Compose Procedure

1. Create the production environment file:

```powershell
Copy-Item .env.production.example .env.production
```

2. Edit `.env.production` and provide real values.

3. Build and start the application:

```powershell
docker compose --env-file .env.production up -d --build
```

4. Apply checked-in Prisma migrations:

```powershell
docker compose --env-file .env.production --profile tools run --rm prisma-tools npm run db:migrate:deploy
```

5. If the database was previously created with `prisma db push`, back it up and baseline the initial migration one time instead of applying it to an already-created schema:

```powershell
docker compose --env-file .env.production --profile tools run --rm prisma-tools npm run db:migrate:baseline
```

6. Create or update private Supabase Storage buckets:

```powershell
docker compose --env-file .env.production --profile tools run --rm prisma-tools npm run storage:setup
```

7. Seed only when intentionally needed:

```powershell
docker compose --env-file .env.production --profile tools run --rm -e ALLOW_PRODUCTION_SEED=true prisma-tools npm run db:seed
```

8. View logs:

```powershell
docker compose --env-file .env.production logs -f cest-portal
```

9. Stop the stack:

```powershell
docker compose --env-file .env.production down
```

### 12.5 Ports

The Compose file maps:

```text
${APP_PORT:-3000}:3000
```

Set `APP_PORT` in `.env.production` to change the host-side port.

### 12.6 Cloudflare Tunnel

The optional Cloudflare Compose file requires:

| Variable | Purpose |
| --- | --- |
| `CLOUDFLARE_TUNNEL_TOKEN` | Token used by `cloudflared tunnel run`. |

Cloudflare tunnel setup outside the Compose file is not explicitly defined in the current project files.

---

## 13. Vercel and Production Deployment Notes

### 13.1 Vercel Configuration

The repository includes `vercel.json`. It defines cron jobs:

| Path | Schedule |
| --- | --- |
| `/api/notifications/run` | `0 22 * * *` |
| `/api/notifications/quarterly-report/check` | `0 1 * * *` |
| `/api/cron/security-maintenance` | `30 18 * * *` |

It also defines function duration settings for selected routes, including quarterly report operations, fund utilization exports, and tracker document routes.

### 13.2 Next.js Standalone Output

`next.config.js` sets:

```js
output: "standalone"
```

This supports production deployments that run the generated standalone server. Docker uses this output.

### 13.3 Production Environment Variables

Production deployments must configure all required environment variables in the hosting platform or `.env.production`, including:

1. Database URLs.
2. Auth secrets and URLs.
3. Supabase keys and bucket names.
4. SMTP settings.
5. AI keys if AI features are enabled.
6. Redis credentials if Upstash-backed rate limits are used.
7. `CRON_SECRET`.
8. Encryption keys.
9. Public base URL and public Supabase values.
10. `SUPABASE_DB_URL` and `BACKUP_PASSWORD` as GitHub Actions secrets when automated database backups are enabled.

### 13.4 Cron Security

Cron endpoints are protected by `CRON_SECRET`. Vercel Cron or an external scheduler must send the expected authorization value according to the implementation.

For Docker deployments, `DEPLOYMENT.md` notes that an external scheduler is required for cron-like background jobs.

The repository includes an external scheduler helper:

```powershell
npm run cron:run
```

Set `CRON_BASE_URL` to the deployed application URL before using the helper. To run one job, pass the job name:

```powershell
npm run cron:run -- security-maintenance
```

### 13.5 Automated Database Backups

The repository includes `.github/workflows/database-backup.yml`, which creates a daily encrypted PostgreSQL export at `2:00 AM Asia/Manila`.

Configure these GitHub Actions repository secrets:

1. `SUPABASE_DB_URL` - production PostgreSQL connection string.
2. `BACKUP_PASSWORD` - strong encryption password for backup artifacts.

After configuring secrets, run the workflow manually once from `Actions -> Database Backup -> Run workflow` and confirm that an encrypted artifact is uploaded.

The workflow backs up the database only. Supabase Storage files require a separate backup procedure. See `docs/DATABASE_BACKUPS.md` for restore-drill commands and operational notes.

### 13.6 Security Headers

`next.config.js` configures security-related headers, including:

1. Content Security Policy behavior.
2. Frame and content-type protections.
3. Referrer policy.
4. Permissions policy for camera, microphone, and geolocation.
5. Production HSTS.

The policy includes support for Jitsi meeting domains.

---

## 14. File and Folder Structure

The following structure summarizes important repository directories and files:

| Path | Purpose |
| --- | --- |
| `src/app` | Next.js App Router pages, layouts, route groups, and public routes. |
| `src/app/api` | Backend API route handlers. |
| `src/app/(auth)` | Authentication-related pages such as login and password reset. |
| `src/app/(dashboard)` | Authenticated dashboard and operations pages. |
| `src/app/track`, `src/app/tracker`, `src/app/scan` | Public and internal tracking routes. |
| `src/app/meet` | Meeting-room route integration. |
| `src/components` | Shared and feature-specific React components. |
| `src/components/ui` | shadcn/ui-style reusable UI components. |
| `src/components/projects` | Project management and project detail components. |
| `src/components/dashboard` | Dashboard analytics components. |
| `src/components/map` | Map and geospatial components. |
| `src/components/chat` | Internal chat components. |
| `src/components/notifications` | Notification and notification settings UI. |
| `src/components/quarterly-reports` | Quarterly report components. |
| `src/components/reports` | Reporting components. |
| `src/config` | Permission configuration and checklist-related templates. |
| `src/hooks` | React hooks. |
| `src/lib` | Server/client utilities, auth, Prisma, storage, exports, notifications, AI, and helpers. |
| `src/stores` | Zustand state stores. |
| `prisma/schema.prisma` | Prisma data model and enums. |
| `prisma/seed.ts` | Seed script for roles, users, permissions, settings, and baseline data. |
| `public` | Static public assets. |
| `public/eastern-visayas.geojson` | Local geospatial boundary data. |
| `public/import-templates` | CSV import templates for supported modules. |
| `Dockerfile` | Production container build definition. |
| `docker-compose.yml` | Docker Compose application and tool services. |
| `docker-compose.cloudflare.yml` | Optional Cloudflare tunnel sidecar. |
| `next.config.js` | Next.js configuration, standalone output, headers, image rules, and external packages. |
| `vercel.json` | Vercel cron and function configuration. |
| `package.json` | npm scripts and dependency definitions. |
| `prisma.config.ts` | Prisma CLI configuration. |

### 14.1 Import Templates

The public import template directory includes templates for modules such as:

1. Announcements.
2. Budget allocations.
3. Document checklist.
4. Donation registry.
5. Fund utilization.
6. Funding checklist.
7. Logbook.
8. Notification rules.
9. Projects.
10. Quarterly CEST, ELCAC, EPAHP, and 4Ps reports.
11. Reports analytics.
12. Tracker documents.
13. Users.

Preserve template headers when preparing imports.

---

## 15. Verification Checklist

After installation, verify the following:

| Check | Procedure | Expected Result |
| --- | --- | --- |
| Dependencies installed | Run `npm install`. | Installation completes without unresolved package errors. |
| Prisma Client generated | Run `npm run db:generate`. | Prisma Client generation succeeds. |
| Database schema applied | Run `npm run db:migrate:deploy`. | Checked-in migrations are applied. |
| Migration status checked | Run `npm run db:migrate:status`. | Prisma reports migration state. |
| Storage buckets provisioned | Run `npm run storage:setup`. | Required private Supabase buckets exist. |
| Seed completed | Run `npm run db:seed`. | Baseline users, roles, permissions, and settings are created. |
| Development server starts | Run `npm run dev`. | Next.js starts on localhost. |
| Login page loads | Open `http://localhost:3000/login`. | Login interface appears. |
| Dashboard accessible | Sign in with a seeded account. | Dashboard loads according to role. |
| API routes respond | Use portal pages that call APIs. | Data loads without server errors. |
| Supabase storage works | Upload a supported file in a storage-backed module. | File uploads and can be downloaded or previewed. |
| Database backup workflow works | Add `SUPABASE_DB_URL` and `BACKUP_PASSWORD` GitHub Actions secrets, then manually run `Database Backup`. | Encrypted backup artifact is uploaded. |
| Email works | Send password reset, login code, or test email where available. | Email is delivered. |
| AI works | Use chatbot or inspection analysis with configured keys. | AI response is returned. |
| PDF export works | Generate a supported PDF. | PDF downloads successfully. |
| Docker works | Run Docker Compose. | Container health check passes and app responds. |

Some checks require real external services and valid secrets.

---

## 16. Troubleshooting

### 16.1 npm Install Failures

Possible causes:

1. Unsupported Node.js version.
2. Network or registry access issue.
3. Native dependency build issue.
4. Prisma generation running before environment configuration.

Recommended actions:

1. Confirm Node.js 20 or later.
2. Delete `node_modules` and reinstall if dependency state is corrupted.
3. Run `npm install` again.
4. Run `npm run db:generate` after environment variables are configured.

### 16.2 Database Connection Errors

Possible causes:

1. Incorrect `DATABASE_URL`.
2. PostgreSQL server is not running.
3. Database user lacks permissions.
4. Network firewall or SSL configuration issue.

Recommended actions:

1. Verify the database URL.
2. Confirm the database exists.
3. Test the database credentials with a PostgreSQL client.
4. Run `npm run db:migrate:deploy` again after correcting the connection.

### 16.3 Prisma Generate or Push Issues

Possible causes:

1. Missing environment variables.
2. Invalid Prisma schema change.
3. Database connection failure.
4. Prisma version mismatch after dependency changes.

Recommended actions:

1. Check `.env`.
2. Run `npm run db:generate`.
3. Run `npm run db:migrate:deploy`.
4. Review Prisma error output carefully.

### 16.4 Seed Failures

Possible causes:

1. Missing seed password variables.
2. Seed passwords are placeholders.
3. Seed passwords are shorter than required.
4. Production seed attempted without `ALLOW_PRODUCTION_SEED=true`.

Recommended actions:

1. Set all required `SEED_*_PASSWORD` variables.
2. Use strong non-placeholder passwords.
3. Set `ALLOW_PRODUCTION_SEED=true` only for intentional production seeding.

### 16.5 Auth.js / NextAuth Secret Errors

Possible causes:

1. Missing `AUTH_SECRET`.
2. Incorrect `AUTH_URL` or `NEXTAUTH_URL`.
3. Mismatch between local URL and configured callback URL.

Recommended actions:

1. Set a strong `AUTH_SECRET`.
2. Confirm `AUTH_URL`, `NEXTAUTH_URL`, and `NEXT_PUBLIC_BASE_URL`.
3. Restart the development or production server after changing environment variables.

### 16.6 SMTP and Email Failures

Possible causes:

1. Incorrect SMTP host, port, or secure setting.
2. Invalid SMTP username or password.
3. Provider blocks password authentication.
4. Sender address is not authorized.

Recommended actions:

1. Verify all `SMTP_*` variables.
2. Use an app password if required by the provider.
3. Use the notification settings test email control where available.
4. Check server logs for SMTP transport errors.

### 16.7 Supabase Storage Failures

Possible causes:

1. Missing Supabase URL or keys.
2. Bucket does not exist.
3. Incorrect service role key.
4. Storage policy blocks the operation.
5. File exceeds module limits.

Recommended actions:

1. Verify Supabase environment variables.
2. Create required buckets.
3. Confirm server-side routes have service-role access.
4. Retry with a supported file type and smaller file.

### 16.8 Puppeteer or Chromium Issues

Possible causes:

1. Missing Chromium runtime dependencies.
2. Sandbox restrictions in the hosting environment.
3. Incorrect `PDF_CHROMIUM_SANDBOX_MODE`.
4. Missing font packages in a custom container.

Recommended actions:

1. Use the provided Dockerfile for container deployments.
2. Set `PDF_CHROMIUM_SANDBOX_MODE` according to environment requirements.
3. Configure `CHROME_PATH` only if a custom Chromium binary is required.
4. Review server logs for PDF generation routes.

### 16.9 AI API Misconfiguration

Possible causes:

1. Missing `GEMINI_API_KEY`.
2. Missing `GROQ_API_KEY`.
3. Invalid model name.
4. Rate limits reached.
5. Unsupported or oversized image for vision analysis.

Recommended actions:

1. Verify AI keys.
2. Confirm model names in environment variables.
3. Reduce image size.
4. Wait for the rate-limit window to reset.

### 16.10 Docker Build or Run Issues

Possible causes:

1. Missing `.env.production`.
2. Missing build-time public environment values.
3. Database not reachable from container.
4. Prisma schema not pushed.
5. Container health check fails.

Recommended actions:

1. Confirm `.env.production` exists.
2. Run `docker compose --env-file .env.production up -d --build`.
3. Apply schema with the `prisma-tools` profile.
4. Check logs with `docker compose --env-file .env.production logs -f cest-portal`.

### 16.11 Vercel Deployment Issues

Possible causes:

1. Missing production environment variables.
2. Cron secret not configured.
3. PostgreSQL connection limits.
4. Supabase or SMTP secrets missing.
5. PDF generation route exceeds runtime constraints.

Recommended actions:

1. Configure environment variables in Vercel.
2. Confirm `CRON_SECRET`.
3. Use appropriate database pooling configuration.
4. Review `vercel.json` function settings.
5. Check Vercel function logs.

---

## 17. Maintenance Notes

### 17.1 Updating Dependencies

Use npm to update dependencies and review breaking changes carefully:

```powershell
npm outdated
npm update
```

After dependency changes:

```powershell
npm install
npm run db:generate
npm run build
npm run lint
```

The repository defines `npm run verify` for lint and production build verification. A dedicated unit or end-to-end test suite is not explicitly defined in the current project files.

### 17.2 Managing Prisma Schema Changes

When the Prisma schema changes:

1. Review `prisma/schema.prisma`.
2. Apply the change to a development database.
3. Run `npm run db:generate`.
4. Run `npm run db:migrate:dev -- --name <migration-name>` for development schema changes.
5. Run `npm run db:migrate:deploy` when applying checked-in migrations to deployment databases.
6. Verify affected modules manually.

Because checked-in migrations are now present, deployment teams should use migration review, database backups, and `npm run db:migrate:deploy` as the controlled production schema-change process.

### 17.3 Protecting Environment Files

1. Never commit real environment files.
2. Rotate secrets if exposed.
3. Use strong values for authentication and encryption keys.
4. Keep production and development credentials separate.

### 17.4 Backup Considerations

Back up:

1. PostgreSQL database.
2. Supabase Storage buckets.
3. Production environment secrets.
4. Deployment configuration.

The repository defines a daily encrypted PostgreSQL backup workflow in `.github/workflows/database-backup.yml`, with operational guidance in `docs/DATABASE_BACKUPS.md`. Store `SUPABASE_DB_URL` and `BACKUP_PASSWORD` as GitHub Actions secrets, not as committed environment values.

Test restoration regularly against a temporary database. The database backup does not include Supabase Storage files, so uploaded documents, avatars, chat attachments, and forms still need a separate storage backup procedure.

### 17.5 Monitoring Scheduled Jobs

Monitor cron routes and scheduled notification jobs. For Docker deployments, configure an external scheduler to call cron endpoints with the required secret. For Vercel deployments, review `vercel.json` cron definitions.

---

## 18. Conclusion

The CEST Portal is a full-stack Next.js application that depends on PostgreSQL, Prisma, Auth.js, Supabase Storage, SMTP, optional AI providers, and optional Redis-backed rate limiting. The repository provides local development commands, Prisma setup scripts, Docker support, Vercel cron configuration, and Next.js standalone output. A successful installation requires careful environment configuration, database initialization, storage setup, and verification of authentication, upload, email, export, and AI-dependent workflows.
