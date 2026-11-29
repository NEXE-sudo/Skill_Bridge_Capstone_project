# Implementation status

## Implemented

- Student, recruiter, and administrator role-protected workflows.
- Account registration, email verification, login, persisted revocable cookie sessions, logout, password reset, and account suspension checks.
- Configurable email delivery (`AUTH_EMAIL_MODE=enabled|disabled`): enabled remains the default; temporary disabled mode auto-verifies new accounts, bypasses only email verification, and makes email-based reset requests unavailable without SMTP.
- Public job search with validated filters, newest/oldest ordering, and pagination.
- Recruiter listing ownership checks, applicant filtering/pagination, and resume access restricted to applicants for the recruiter's own jobs.
- Draft-only recruiter listing deletion; closed listings can be reopened without removing application history.
- Duplicate application prevention and explicit application status/withdrawal rules.
- Resume extension/MIME/signature checks, a 5 MiB limit, authenticated retrieval, private S3-compatible production adapter, and replacement/deletion that preserves application snapshots.
- Redis-backed shared rate limiting when configured; production requires Redis and fails closed if its store is unavailable.
- Transactional audit records for administrator moderation and user status changes.
- PostgreSQL schema constraints, migrations, synthetic seed data, responsive layouts, and loading/error/empty states in major views.
- Backend PostgreSQL integration tests, frontend component tests, Playwright role workflows, and an automated axe scan on the public landing page.
- Local-development and production Compose definitions, API/client/migration images, readiness health check, and scheduled cleanup command for expired auth records.
- The auth cleanup command was exercised with expired and active test records; expired/old records were removed while active records remained.

## Current verification evidence

For the email-mode change:

- Backend/frontend type checks and lint passed.
- Database-independent backend tests passed (12), including email configuration/provider tests (3); frontend component tests passed (8).
- All 8 Chromium end-to-end tests passed, including disabled-mode registration/login and verification/reset messaging; the landing-page axe scan reported no automated WCAG 2.1 A/AA violations.
- Production build passed.
- The full backend test command was attempted, but its PostgreSQL-backed API suite failed during Prisma test-user setup. The Docker daemon was unavailable, so database-backed integration tests could not be verified in this environment.

These checks do not prove that hosted deployment, production database, live email delivery, cloud storage policies, ingress, backups, restore, or external monitoring work.

## Remaining release work

The repository is not yet verified for public production deployment. High-priority residuals include production deployment/external-service configuration not being tested, and lack of full resume parsing/malware scanning. Medium/low items include operational backup/restore/monitoring, automated cleanup scheduling, MFA requirements, comprehensive role-specific accessibility/responsive review, and deeper end-to-end coverage. See [PRODUCTION_READINESS.md](./PRODUCTION_READINESS.md).
