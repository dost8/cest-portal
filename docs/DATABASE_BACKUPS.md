# Database Backups

The CEST Portal uses PostgreSQL through Prisma. This repository includes a GitHub Actions workflow that exports an encrypted
database backup every day.

## Schedule

The workflow is located at `.github/workflows/database-backup.yml`.

It runs daily at `2:00 AM Asia/Manila` and can also be started manually from GitHub Actions with `workflow_dispatch`.

## Required GitHub Secrets

Add these secrets in the GitHub repository:

- `SUPABASE_DB_URL` - PostgreSQL connection string for the production database.
- `BACKUP_PASSWORD` - Strong password used to encrypt the backup archive.

For Supabase-hosted databases, use the database connection string from the Supabase project dashboard. Prefer the direct
database connection string for backup jobs when available, and include SSL requirements if your database URL needs them.

Do not commit these values to the repository.

## Backup Contents

Each backup artifact contains only encrypted files:

- `cest-portal-db-<timestamp>.tar.gz.gpg`
- `cest-portal-db-<timestamp>.tar.gz.gpg.sha256`

After decryption and extraction, the backup contains:

- `roles.sql` - database roles.
- `schema.sql` - database structure.
- `data.sql` - table data exported with COPY statements.

## Manual Test Run

After adding the secrets, open the GitHub repository and run:

`Actions -> Database Backup -> Run workflow`

Confirm that the run uploads an encrypted artifact.

## Restore Drill

Always restore to a temporary or newly provisioned database first. Do not restore directly over production unless an approved
recovery procedure requires it.

Download the encrypted artifact, then verify and decrypt it:

```bash
sha256sum -c cest-portal-db-<timestamp>.tar.gz.gpg.sha256
gpg --batch --yes --passphrase "$BACKUP_PASSWORD" \
  --output cest-portal-db-<timestamp>.tar.gz \
  --decrypt cest-portal-db-<timestamp>.tar.gz.gpg
tar -xzf cest-portal-db-<timestamp>.tar.gz
```

Restore into an empty test database:

```bash
psql "$RESTORE_DATABASE_URL" -f cest-portal-db-<timestamp>/roles.sql
psql "$RESTORE_DATABASE_URL" -f cest-portal-db-<timestamp>/schema.sql
psql "$RESTORE_DATABASE_URL" -f cest-portal-db-<timestamp>/data.sql
```

Some managed database providers restrict role restoration. If `roles.sql` fails in a managed environment, review the error and
restore `schema.sql` and `data.sql` into a correctly provisioned database role.

## Storage Files

This workflow backs up the PostgreSQL database only. Supabase Storage files, including uploaded documents, avatars, chat
attachments, and forms, need a separate storage backup procedure.
