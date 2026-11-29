# Implementation status

## Implemented

- Student, recruiter, and administrator role-protected workflows.
- Student and recruiter account registration with unique email identifiers, bcrypt password hashing, email-based login, persisted revocable cookie sessions, logout, and account suspension checks.
- Email verification and email-based password recovery are outside the current capstone scope; the application has no outbound-email dependency.
- Public job search with validated filters, newest/oldest ordering, and pagination.
- Recruiter listing ownership checks, applicant filtering/pagination, and resume access restricted to applicants for the recruiter's own jobs.
- Draft-only recruiter listing deletion; closed listings can be reopened without removing application history.
- Duplicate application prevention and explicit application status/withdrawal rules.
- Resume extension/MIME/signature checks, a 5 MiB limit, authenticated retrieval, private S3-compatible production adapter, and replacement/deletion that preserves application snapshots.
- Redis-backed shared rate limiting when configured; production requires Redis and fails closed if its store is unavailable.
- Transactional audit records for administrator moderation and user status changes.
- PostgreSQL schema constraints, migrations, synthetic seed data, responsive layouts, and loading/error/empty states in major views.
- Backend PostgreSQL integration tests, frontend component tests, Playwright role workflows, and an automated axe scan on the public landing page.
- Local-development and production Compose definitions, API/client/migration images, readiness health check, and maintenance command for expired sessions.
- The expired-session cleanup command removes expired and long-revoked session records.

## Current verification evidence

For the email-infrastructure removal:

- Backend and frontend type checks and lint passed.
- Nine backend resume-storage tests and six frontend component tests passed. The PostgreSQL-backed API suite could not run because `localhost:5432` refused the connection; its 14 tests were skipped during suite setup.
- All five Chromium end-to-end tests passed, including student registration followed by login.
- Production build, Prisma schema validation, both Compose configuration checks, and dependency audit passed; `npm audit --audit-level=high` reported zero vulnerabilities.
- Prisma migration status could not be checked because the local PostgreSQL server was unavailable (`P1001`). The new forward migration was not applied in this environment.

These checks do not prove that hosted deployment, production database, cloud storage policies, ingress, backups, restore, or external monitoring work.

## Remaining release work

The repository is not yet verified for public production deployment. High-priority residuals include production deployment/external-service configuration not being tested, and lack of full resume parsing/malware scanning. Medium/low items include operational backup/restore/monitoring, automated cleanup scheduling, MFA requirements, comprehensive role-specific accessibility/responsive review, and deeper end-to-end coverage. See [PRODUCTION_READINESS.md](./PRODUCTION_READINESS.md).
