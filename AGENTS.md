# Developer & Agent Guidelines — METI Task Tracker

This repository is maintained with strict architectural standards, security principles, and performance requirements. All human engineers and AI coding agents MUST adhere to these rules.

## 1. System Architecture Overview

- **Frontend**: Vanilla JavaScript (`dashboard-ui.js`, `analytics-engine.js`), HTML (`dashboard.html`, `index.html`, `analytics.html`, `health.html`), CSS (`dashboard-ui.css`, `shared-theme.css`). Hosted on GitHub Pages.
- **Backend API**: Cloudflare Workers (`backend/src/index.js`), using `@libsql/client/web` for edge SQLite interactions.
- **Database Provider**: **Turso (LibSQL)**. Cloudflare D1 has been completely removed.
- **Three-Database Multi-DB Architecture**:
  1. `new-database` (`TURSO_ACTIVE_URL` / `TURSO_ACTIVE_TOKEN`): Active database for task submissions, user management, authentication, queues, and sync lock.
  2. `archive-2025` (`TURSO_ARCHIVE_2025_URL` / `TURSO_ARCHIVE_2025_TOKEN`): Dedicated historical storage for year 2025.
  3. `archive-2026` (`TURSO_ARCHIVE_2026_URL` / `TURSO_ARCHIVE_2026_TOKEN`): Dedicated historical storage for year 2026.

## 2. Core Operational Rules for AI Agents

1. **Turso as Database Provider**: Never reintroduce Cloudflare D1 bindings, queries, or configuration. All database access MUST route through `backend/src/db.js`.
2. **Never Expose Credentials**: Database URLs and JWT tokens MUST NEVER be committed to Git, embedded in frontend files, or displayed in output logs. Always use server-side environment variables and Cloudflare Secrets.
3. **No Destructive Database Changes**: Never run `DROP TABLE` or delete production records without explicit written authorization from the system administrator.
4. **Data Isolation**: Never transfer historical records into `new-database`. All newly created records must be saved strictly in `new-database`.
5. **Safe Synchronization**: When syncing external sources (such as Google Sheets), always use persistent checkpoints (`sync_checkpoints`) and distributed locking (`sync_lock`). Never initiate a sync from row 0 that backfills historical data.
6. **Testing Verification**: Always run the automated test suite before and after making changes:
   ```bash
   # From root:
   npm test
   # Or individually:
   node scripts/test_all_pages.js
   cd backend && node --test test/*.test.js
   ```

## 3. Directory Layout

- `backend/`:
  - `src/index.js`: Main Cloudflare Worker entry point and API route dispatcher.
  - `src/db.js`: Centralized multi-database Turso connector and LibSQL client manager.
  - `src/column_mapping.js`: Authoritative bi-directional column mapping dictionary.
  - `schemas/active_schema.sql`: Schema definition for `new-database` (17 business fields + operational tables).
  - `schemas/archive_2025_schema.sql`: Authoritative schema for `archive-2025` (15 distinct business fields).
  - `schemas/archive_2026_schema.sql`: Authoritative schema for `archive-2026` (17 business fields).
  - `scripts/init_turso_databases.mjs`: CLI tool to initialize schemas on all 3 databases.
  - `scripts/setup_admin.mjs`: CLI tool to safely create the root Super Admin account.
  - `test/`: Automated test suites (`backend.test.js`, `super_admin.test.js`).
- `scripts/`:
  - `test_all_pages.js`: In-memory DOM test suite verifying all 9 analytics pages.
  - `build_minify.js`: Production minification build tool.
- `docs/`: Detailed architectural and database guides.
