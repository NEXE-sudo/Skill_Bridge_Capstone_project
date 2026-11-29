# SkillBridge

SkillBridge is a full-stack career portal for students, recruiters, and administrators. It provides job discovery, saved opportunities, application tracking, listing management, applicant review, and moderated administration.

## Stack

- React 19, TypeScript, Vite, React Router, TanStack Query
- Express 5, TypeScript, Zod, JWT session cookies, bcrypt
- PostgreSQL, Prisma 7, Redis
- S3-compatible private resume storage and SMTP account email
- Docker Compose, Vitest, Playwright, GitHub Actions

## Repository structure

- `client/` — React application, browser tests, and Nginx container
- `server/` — REST API, integration tests, email and resume-storage adapters
- `prisma/` — schema, migrations, seed, and auth-record cleanup command
- `docs/` — API, architecture, development, security, database, and readiness documentation
- `.github/workflows/` — CI checks and production image builds

## Prerequisites

- Node.js 22+
- npm 10+
- Docker Desktop or compatible Docker Engine with Compose

## Local setup

```bash
cp .env.example .env
docker compose up -d
npm ci
npx prisma generate
npx prisma migrate dev
npm run db:seed
npm run dev
```

The local Compose file starts PostgreSQL and Redis. The API and web development server run through npm:

- Web app: http://localhost:5173
- API: http://localhost:4000
- Liveness: http://localhost:4000/api/health
- Readiness (database and configured Redis): http://localhost:4000/api/ready

Set a local random `JWT_SECRET` of at least 32 characters and a strong `ADMIN_SEED_PASSWORD` before seeding. In development, email messages are written to the API console; they are not delivered to a mailbox. The example uses local resume storage only. Do not use the development `.env` values in production.

The synthetic seed is disabled in production and refuses to run if the database already contains users. It resets all application data when explicitly enabled; use `ALLOW_DESTRUCTIVE_SEED_RESET=true npm run db:seed` only for a disposable local database.

## Demo accounts

Local seed credentials:

| Role | Email | Password |
|---|---|---|
| Student | student1@skillbridge.local | Student123! |
| Student | student2@skillbridge.local | Student123! |
| Student | student3@skillbridge.local | Student123! |
| Recruiter | recruiter1@skillbridge.local | Recruiter123! |
| Recruiter | recruiter2@skillbridge.local | Recruiter123! |
| Admin | value of `ADMIN_SEED_EMAIL` | value of `ADMIN_SEED_PASSWORD` |

These are synthetic development accounts. Never deploy the seed credentials or expose seeded data publicly.

## Useful commands

```bash
npm run dev
npm run typecheck
npm run lint
npm test
npm run test:e2e
npm run build
npm run db:migrate
npm run db:seed
npm run db:cleanup-auth
```

The auth cleanup command removes expired session and account-action token records; run it only against the intended database under an operational retention schedule. See [development guidance](./docs/DEVELOPMENT.md) for testing and [database notes](./docs/DATABASE.md) for migrations.

## Temporary email-free demonstration mode

Email remains enabled by default. To run a temporary demonstration without an SMTP provider, explicitly set `AUTH_EMAIL_MODE=disabled` in the server environment. New student and recruiter accounts are marked verified, existing verification checks are bypassed, and no verification or reset email is sent. Password-reset requests return a consistent notice that email reset is unavailable; previously issued, unexpired reset links can still be used.

This mode does not prove email ownership: anyone can register using an address they do not control. Use it only for isolated demonstrations/testing, not a public production launch. To restore normal behavior, set `AUTH_EMAIL_MODE=enabled` and configure both `SMTP_URL` and `EMAIL_FROM`. Omitting the mode also defaults to `enabled`; production startup then requires the SMTP configuration.

## Production deployment template

`docker-compose.production.yml` is a host-neutral template with private PostgreSQL and Redis services, a one-shot migration service, an API container, and an Nginx-served client. It builds successfully but is **not a hosted deployment**. It expects a TLS-terminating ingress, a private S3-compatible bucket, and production secrets supplied outside version control. SMTP is required when email mode is enabled.

1. Copy `.env.production.example` to a protected location, replace every placeholder, and supply it through a secret manager or a tightly permissioned host file. Do not commit the resulting file.
2. Configure the bucket for blocked public access and least-privilege API access. If `AUTH_EMAIL_MODE=enabled`, configure the SMTP sender and test delivery outside this repository. For a temporary email-free demo, explicitly set `AUTH_EMAIL_MODE=disabled` and leave SMTP values empty.
3. Configure the ingress to sanitize forwarded headers and send HTTPS traffic to the loopback-bound web container. Review `TRUST_PROXY` for the actual proxy chain.
4. Apply migrations after taking a database backup, then start the services:

   ```bash
   docker compose --env-file .env.production -f docker-compose.production.yml up -d --build
   ```

5. Verify `/api/ready`, registration/login, password reset behavior for the selected email mode, resume upload and authorized retrieval, backups, logs, alerts, and restore procedures in the actual target environment.

The Compose file and images were validated locally; bucket policies, SMTP delivery, TLS ingress, secrets handling, backups, restore, monitoring, and hosted behavior were not. Review [the production-readiness checklist](./docs/PRODUCTION_READINESS.md) before treating this template as deployable.

## Vercel deployment

Set the Vercel project's Root Directory to the repository root. The root `vercel.json` defines a Vite `client` service and an Express `server` service. Requests under `/api/` are routed to the server unchanged; all other paths are routed to the client. The browser calls the API through same-origin `/api/...` paths.

No Vercel service binding is needed: the client makes browser requests through public routing, and the server does not call the client service. PostgreSQL, Redis, S3, and SMTP are external dependencies, not Vercel application services.

For Vercel Marketplace Amazon S3, configure the server service with `RESUME_STORAGE_PROVIDER=s3`, `DATABASE_URL`, `REDIS_URL`, `JWT_SECRET` (at least 32 characters), `CLIENT_ORIGIN` and `PUBLIC_APP_URL` (the deployed site URL), and `AUTH_EMAIL_MODE`. The Marketplace integration provides `S3_BUCKET_NAME`, `AWS_ROLE_ARN`, and `AWS_REGION`; the server uses Vercel's `@vercel/oidc-aws-credentials-provider` to obtain temporary credentials. Keep these variables server-only, pin `AWS_REGION` to the bucket's actual region, and do not configure static AWS access keys. `AWS_RESOURCE_ARN` and `AWS_ACCOUNT_ID` are not required by the application. Do not set `RESUME_S3_ENDPOINT` for standard AWS S3.

The Marketplace values take precedence over `RESUME_S3_BUCKET` and `RESUME_S3_REGION`. If `S3_BUCKET_NAME`, `AWS_ROLE_ARN`, `AWS_RESOURCE_ARN`, or `AWS_ACCOUNT_ID` is present (or production is running on Vercel), all three required values `S3_BUCKET_NAME`, `AWS_REGION`, and `AWS_ROLE_ARN` must be available; the application fails at startup instead of falling back to legacy values. For local development or other S3-compatible providers, continue using `RESUME_S3_BUCKET` and `RESUME_S3_REGION`; `RESUME_S3_ENDPOINT` and `RESUME_S3_FORCE_PATH_STYLE` are for compatible providers only. `RESUME_S3_KMS_KEY_ID` remains optional. Ensure the AWS role's trust policy allows this Vercel project/environment and its permissions are limited to the required private object and optional KMS actions.

For email, set `AUTH_EMAIL_MODE=enabled` and provide `SMTP_URL` plus `EMAIL_FROM` for normal operation. To deploy a temporary demo without SMTP, explicitly set `AUTH_EMAIL_MODE=disabled`; this allows unverified email addresses and disables email reset requests. Do not use the bypass for a public production launch. Apply Prisma migrations with `npx prisma migrate deploy` before sending traffic; the service build generates Prisma Client. After deploying, exercise registration/login and the password-reset response for the selected mode. Also test authenticated resume upload, retrieval, and deletion, then verify the object remains private and encrypted in S3. Unit tests mock AWS and OIDC; they do not prove the live role trust policy or bucket permissions.

Resume uploads are limited to 4 MB to stay within Vercel Function request-size limits.
