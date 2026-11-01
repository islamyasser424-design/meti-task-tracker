# MEEG Secure Backend — Cloudflare Workers & Turso Multi-Database

Unified secure backend service running on Cloudflare Workers, providing zero-credential frontend isolation, role-based access control, parameterized LibSQL database queries, and high-performance analytics.

## Architecture

- **Runtime**: Cloudflare Workers (Edge runtime via `@libsql/client/web`)
- **Primary Database (`new-database`)**: All live task submissions, user management, authentication, custom queues, custom QTC, and sync lock/telemetry.
- **Archive 2025 Database (`archive-2025`)**: Read-optimized historical storage for 2025 tasks.
- **Archive 2026 Database (`archive-2026`)**: Read-optimized historical storage for 2026 tasks.
- **Security**: PBKDF2-SHA256 password hashing (100k+ iterations), HMAC-SHA256 cryptographically signed session tokens (8-hour expiration), dual cookie & Bearer token auth, rate limiting, and masked sensitive PII.

## Environment Variables & Cloudflare Secrets

Set the following secrets in Cloudflare Workers using `wrangler secret put <KEY>`:

| Secret Key | Description |
|---|---|
| `TURSO_ACTIVE_URL` | Turso database URL for `new-database` |
| `TURSO_ACTIVE_TOKEN` | Turso authentication token for `new-database` |
| `TURSO_ARCHIVE_2025_URL` | Turso database URL for `archive-2025` |
| `TURSO_ARCHIVE_2025_TOKEN` | Turso authentication token for `archive-2025` |
| `TURSO_ARCHIVE_2026_URL` | Turso database URL for `archive-2026` |
| `TURSO_ARCHIVE_2026_TOKEN` | Turso authentication token for `archive-2026` |
| `SESSION_SECRET` | 32+ character random secret for signing session tokens |
| `ADMIN_SETUP_TOKEN` | Optional one-time token for root admin creation/reset |
| `MAILER_WEBHOOK_URL` | Webhook URL for Google Apps Script OTP mailer |

## Local Development & Testing

```bash
cd backend
npm install
npm test
```

## Initial Database Provisioning

To initialize schemas in all three databases:
```bash
node scripts/init_turso_databases.mjs
```

To securely create the initial root Super Admin account:
```bash
node scripts/setup_admin.mjs
```
