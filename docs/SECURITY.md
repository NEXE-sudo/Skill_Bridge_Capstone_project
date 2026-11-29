# Security

## Implemented controls

SkillBridge uses bcrypt password hashing; JWT sessions with persisted revocation; `HttpOnly` session cookies; a CSRF cookie/header check for state-changing requests; active-account and role checks; resource ownership authorization; Zod input validation; Helmet headers; CORS allowlists; JSON request-size limits; shared Redis rate limiting when configured; parameterized Prisma queries; and resume extension, MIME, size, and PDF-signature checks.

Registration permits only `STUDENT` and `RECRUITER`; passwords are hashed with bcrypt. Email addresses are unique account identifiers, but the application does not verify address ownership. Email verification and email-based password recovery are outside the current capstone scope. Admin user/listing operations write audit records transactionally. Error responses do not return password hashes or internal stack traces.

## Configuration requirements

Use an externally managed random `JWT_SECRET` of at least 32 characters, a production `DATABASE_URL`, exact browser `CLIENT_ORIGIN`, production Redis, and private S3 storage with least-privilege IAM. No outbound-email settings are required. On Vercel, the server uses the Marketplace-provided `S3_BUCKET_NAME`, `AWS_REGION`, and `AWS_ROLE_ARN` with temporary OIDC credentials; do not configure permanent AWS access keys or expose these values to the client. Pin `AWS_REGION` to the bucket's region. Production requires Redis and S3 storage; local filesystem storage is rejected in production. Custom S3-compatible endpoints must use HTTPS in production; do not set a custom endpoint for standard AWS S3. Configure the bucket for blocked public access and grant the API only required object and optional KMS actions.

Registration accepts a syntactically valid, unique email address without proving ownership; that address is used for login. Users who lose their password cannot recover it through email in this project version. JWT session security, password hashing, CSRF, account-status checks, role restrictions, and resource authorization remain enabled.

Set `TRUST_PROXY` to the actual trusted proxy-hop count, not a copied default. The production Compose template assumes two trusted hops (external ingress and Nginx); the ingress must sanitize forwarded headers. Use `AUTH_COOKIE_SAME_SITE=none` only when cross-site cookies are required and HTTPS is enforced. Keep deployment secrets out of source control and use the platform's secret mechanism where available.

## Known residual risks and unverified controls

- Resume validation is not full PDF parsing, content disarm/reconstruction, or malware scanning. Treat uploaded content as untrusted; add a scanning/quarantine process before accepting sensitive production uploads.
- S3 bucket privacy, Vercel OIDC role trust/IAM policy, KMS configuration, object lifecycle/versioning, and backup/recovery have not been tested against a live provider. Mocked tests do not establish that live uploads, retrieval, and deletion work or that objects are private.
- No production HTTPS ingress, trusted-forwarded-header chain, or hosted security-header policy was validated.
- No production penetration test, backup/restore test, monitoring/alerting validation, or incident-response exercise was performed.
- MFA is not implemented. The API and browser tests do not amount to exhaustive route-by-route fuzzing or screen-reader testing.

See [the production-readiness checklist](./PRODUCTION_READINESS.md) for priorities and evidence boundaries.
