# Docker Deployment

This app is packaged as a self-hosted Next.js server container. The image uses Next.js standalone output, listens on port
`3000` inside the container, and expects PostgreSQL, Supabase, SMTP, AI keys, and other integrations through environment
variables.

## Files

- `Dockerfile` - production multi-stage image plus a `tools` target for Prisma/admin commands.
- `.dockerignore` - keeps local build output, dependencies, secrets, and storage out of the image context.
- `docker-compose.yml` - builds and runs the app.
- `docker-compose.cloudflare.yml` - optional Cloudflare Tunnel sidecar.
- `.env.production.example` - production env template for MIS.

## Environment

Create a production env file from the template:

```bash
cp .env.production.example .env.production
```

Fill all required values. At minimum, set:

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
- `CORS_ALLOWED_ORIGINS`

For production, the URL variables should be the final HTTPS domain, for example:

```env
AUTH_URL=https://portal.example.gov.ph
NEXTAUTH_URL=https://portal.example.gov.ph
NEXT_PUBLIC_BASE_URL=https://portal.example.gov.ph
CORS_ALLOWED_ORIGINS=https://portal.example.gov.ph
NODE_ENV=production
```

`NEXT_PUBLIC_*` values are used at build time by Next.js, so rebuild the image when those public values change.

## Build And Run

```bash
docker compose --env-file .env.production up -d --build
```

Check the container:

```bash
docker compose --env-file .env.production ps
docker compose --env-file .env.production logs -f cest-portal
```

Open `http://SERVER_IP:3000` or the configured reverse-proxy domain.

## Database Provisioning

For a first-time approved empty database, apply the checked-in Prisma migrations:

```bash
docker compose --env-file .env.production --profile tools run --rm prisma-tools npm run db:migrate:deploy
```

If the target database was previously provisioned with `prisma db push` before migrations were introduced, back it up and mark
the initial migration as applied one time:

```bash
docker compose --env-file .env.production --profile tools run --rm prisma-tools npm run db:migrate:baseline
```

If `db:migrate:status` reports migrations from the database that are not present in the image, recover and ship those exact
migration folders first. If the original files cannot be recovered, reconcile `_prisma_migrations` only through an approved DBA
procedure after a verified backup.

To seed first users, roles, permissions, and notification defaults, fill the `SEED_*_PASSWORD` values, then run:

```bash
docker compose --env-file .env.production --profile tools run --rm -e ALLOW_PRODUCTION_SEED=true prisma-tools npm run db:seed
```

After first provisioning, remove seed passwords from `.env.production`. For later production schema changes, prefer checked-in
Prisma migrations and `npx prisma migrate deploy`.

## Storage Provisioning

After filling the Supabase environment values, create or update the required private storage buckets:

```bash
docker compose --env-file .env.production --profile tools run --rm prisma-tools npm run storage:setup
```

The script provisions:

- `SUPABASE_DOST_FORMS_BUCKET` or `dost-forms`
- `SUPABASE_UPLOADS_BUCKET` or `uploads`
- `chat-uploads`

Keep these buckets private. The app uses the Supabase service role from server-side routes and serves files through authenticated
download endpoints or signed URLs.

## Cloudflare Options

### Option A: Cloudflare DNS/Proxy To An Origin Server

Run the Docker container on MIS infrastructure, place a reverse proxy such as nginx/Caddy/Traefik in front of
`http://127.0.0.1:3000`, then point Cloudflare DNS to that origin. Use Cloudflare SSL mode `Full (strict)` when the origin has
a valid certificate or Cloudflare Origin Certificate.

Keep Cloudflare caching conservative for this app. Dynamic authenticated pages and API responses should not be cached. It is
safe to cache immutable Next.js static assets under `/_next/static/*`.

### Option B: Cloudflare Tunnel

Create a Cloudflare Tunnel in the MIS Cloudflare account and configure its public hostname service to:

```text
http://cest-portal:3000
```

Set `CLOUDFLARE_TUNNEL_TOKEN` in `.env.production`, then run:

```bash
docker compose --env-file .env.production -f docker-compose.yml -f docker-compose.cloudflare.yml up -d --build
```

## Scheduled Jobs

`vercel.json` cron entries do not run in Docker. MIS needs an external scheduler, Cloudflare Worker Cron Trigger, server cron,
or another job runner to call these routes:

- `/api/notifications/run`
- `/api/notifications/quarterly-report/check`
- `/api/cron/security-maintenance`

Use the configured `CRON_SECRET` as the bearer token if the route requires it.

The repo includes a helper that can be called by server cron, a Cloudflare scheduled worker, or another runner. Set
`CRON_BASE_URL` to the public app URL, then run:

```bash
docker compose --env-file .env.production --profile tools run --rm prisma-tools npm run cron:run
```

To invoke one job, pass its name:

```bash
docker compose --env-file .env.production --profile tools run --rm prisma-tools npm run cron:run -- security-maintenance
```

## Operational Notes

- Keep `.env.production` private and out of git.
- Configure the daily encrypted database backup workflow in GitHub Actions. See `docs/DATABASE_BACKUPS.md`.
- Rebuild after changing `NEXT_PUBLIC_*` values.
- If running multiple app replicas, keep all replicas on the same image build and review shared cache/session requirements.
- PDF exports use Chromium. The Docker template sets `PDF_CHROMIUM_SANDBOX_MODE=disabled` for container compatibility.
