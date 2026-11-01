# METI Task Tracker — Turso Database Architecture & Scaling Guide

## 1. Architecture Overview

METI Task Tracker employs a distributed multi-database architecture backed by **Turso (LibSQL)** and **Cloudflare Workers**. The database layer is segmented into **four distinct databases** to ensure security isolation, zero cross-contamination of historical archives, optimal query performance, and predictable scaling under high task volume (~70,000 new rows/month).

```
+---------------------------------------------------------------------------------+
|                         Cloudflare Workers API Gateway                          |
|                             (backend/src/index.js)                              |
+----------------------------------------+----------------------------------------+
                                         |
                            +------------+------------+
                            |   Central DB Connector  |
                            |    (backend/src/db.js)  |
                            +-----+------+-----+------+
                                  |      |     |      |
           +----------------------+      |     |      +----------------------+
           |                             |     |                             |
           v                             v     v                             v
+--------------------+ +--------------------+ +--------------------+ +--------------------+
|     meti-tasks     | |    new-database    | |    archive-2025    | |    archive-2026    |
| (Authoritative Shared)| (Primary Active)  | |  (Historical 2025) | |  (Historical 2026) |
+--------------------+ +--------------------+ +--------------------+ +--------------------+
| - dashboard_users  | | - task_submissions | | - tasks            | | - tasks            |
|   (6 accounts)     | | - sync_lock        | |   (54,539 records) | |   (0 records)      |
| - custom_queues    | | - sync_checkpoints | | - archive_2025     | | - archive_2026     |
|   (27 queues)      | | - sync_meta        | |   (view)           | |   (view)           |
| - custom_qtc       | | - deleted_tasks    | |                    | |                    |
|   (117 records)    | | - activity_logs    | |                    | |                    |
+--------------------+ +--------------------+ +--------------------+ +--------------------+
```

## 2. Database Specifications

### Database 1: `meti-tasks` (Authoritative Shared Database)
- **Role**: Primary authority for user accounts, session authentication, system configuration, and master entity registries.
- **Status**: Existing production database — **PRESERVED & PROTECTED**. Never overwritten or deleted.
- **Key Tables**:
  - `dashboard_users`: 6 pre-configured administrator, supervisor, and operator accounts with PBKDF2-SHA256 password hashing.
  - `custom_queues`: 27 verified queue definitions with color highlights and visibility flags (`is_hidden`).
  - `custom_qtc`: 117 Quality Tracking Controller (QTC) supervisor records mapped across operational shifts.

### Database 2: `new-database` (Primary Active Task Database)
- **Role**: Active operational database. Receives all live task submissions from the employee form and web dashboard.
- **Status**: Newly provisioned, libSQL-compatible operational database.
- **Access Pattern**: High-frequency read/write (inserts, queries, delta sync).
- **Business Columns (17 Authoritative Fields)**:
  `timestamp`, `shift`, `unit`, `qtc_name`, `yubikey_email`, `labeler_name`, `national_id`, `pc_no`, `modality`, `queue_name`, `task_link`, `task_id`, `object_count`, `pass`, `stage`, `id`, `created_at`.
- **Operational Metadata**: `updated_at`, `source` (default: `'Live'`), `submission_key`.
- **Operational Tables**:
  - `task_submissions` (with backward-compatibility view `tasks`)
  - `sync_lock`: Concurrency control lock for synchronization.
  - `sync_checkpoints`: Checkpoints tracking sync progress.
  - `sync_meta`: Synchronization metadata and telemetry.
  - `deleted_tasks`: Soft deletion and tombstone tracking.
  - `activity_logs`: Administrative actions audit log.

### Database 3: `archive-2025` (Historical 2025 Database)
- **Role**: Dedicated historical repository containing all tasks from calendar year 2025.
- **Status**: Complete bulk import verified with exactly **54,539 historical records**.
- **Access Pattern**: Read-only queries via `/api/archive/2025` for historical comparison, annual analytics, and compliance audits.
- **Business Columns (Exact 15 Fields)**:
  1. `Labelers Data Range` (`labelers_data_range` TEXT)
  2. `Shift` (`shift` TEXT)
  3. `Unit` (`unit` TEXT)
  4. `QTC  Name` (`qtc_name` TEXT)
  5. `Yubikey Email (Numbers only)` (`yubikey_email_numbers_only` TEXT)
  6. `PC No.(الاصل)` (`pc_no_original` TEXT)
  7. `Task Tybe` (`task_tybe` TEXT - intentional historical spelling)
  8. `Skipped Data Range` (`skipped_data_range` TEXT)
  9. `Submissions Data Range` (`submissions_data_range` TEXT)
  10. `Modality` (`modality` TEXT)
  11. `FP & QA` (`fp_qa` TEXT)
  12. `QUEUE` (`queue` TEXT)
  13. `Number of Objects` (`number_of_objects` INTEGER)
  14. `HC Data Range` (`hc_data_range` TEXT)
  15. `Actual ID` (`actual_id` TEXT - distinct from internal ID)
- **Technical & Tracking Metadata**: `id` (INTEGER PK), `created_at` (TEXT), `source` (TEXT), `source_sheet` (TEXT), `source_row` (INTEGER), `import_batch` (TEXT).

### Database 4: `archive-2026` (Historical 2026 Database)
- **Role**: Dedicated storage for archived tasks completed in calendar year 2026.
- **Status**: Newly provisioned, verified with 0 records. Ready to receive annual archival data at the end of 2026.
- **Business Columns (Exact 17 Fields)**: Matches the 17 authoritative active task fields.

---

## 3. Authoritative Business Column Mapping Table

| Original Business Name | Internal SQL Column | Applicable Databases | Type | Semantic Role & Notes |
|:---|:---|:---|:---|:---|
| **Labelers Data Range** | `labelers_data_range` | `archive-2025` | TEXT | Labeler cohort / batch range (2025 only) |
| **Shift** | `shift` | All task databases | TEXT | Working shift: Morning, Night, etc. |
| **Unit** | `unit` | All task databases | TEXT | Floor / department / room unit |
| **QTC  Name** | `qtc_name` | All databases | TEXT | Quality Tracking Controller name |
| **Yubikey Email (Numbers only)** | `yubikey_email_numbers_only` | `archive-2025` | TEXT | Numeric YubiKey identifier string |
| **Yubikey Email** | `yubikey_email` | `new-database`, `archive-2026` | TEXT | Enterprise YubiKey email address |
| **PC No.(الاصل)** | `pc_no_original` | `archive-2025` | TEXT | Original workstation terminal ID |
| **Pc No** | `pc_no` | `new-database`, `archive-2026` | TEXT | Workstation terminal ID (e.g. PC-101) |
| **Task Tybe** | `task_tybe` | `archive-2025` | TEXT | Intentional spelling from 2025 source |
| **Stage** | `stage` | `new-database`, `archive-2026` | TEXT | Production lifecycle stage (Stage 1, etc.) |
| **Skipped Data Range** | `skipped_data_range` | `archive-2025` | TEXT | Range of bypassed / skipped items |
| **Submissions Data Range** | `submissions_data_range` | `archive-2025` | TEXT | Submission batch grouping range |
| **Modality** | `modality` | All task databases | TEXT | Annotation modality (Lidar, 2D Box, Lane, etc.) |
| **FP & QA** | `fp_qa` | `archive-2025` | TEXT | Quality verification state (2025 only) |
| **Pass** | `pass` | `new-database`, `archive-2026` | TEXT | Task pass: FP (First Pass) or QA |
| **QUEUE** | `queue` | `archive-2025` | TEXT | Target queue classification |
| **Queue Name** | `queue_name` | `new-database`, `archive-2026` | TEXT | Target queue name |
| **Number of Objects** | `number_of_objects` | `archive-2025` | INTEGER | Labeled object count (2025 only) |
| **Object Count** | `object_count` | `new-database`, `archive-2026` | INTEGER | Labeled object count |
| **HC Data Range** | `hc_data_range` | `archive-2025` | TEXT | Historical check / headcount range |
| **Actual ID** | `actual_id` | `archive-2025` | TEXT | Actual source ID (distinct from Task ID) |
| **Task ID** | `task_id` | `new-database`, `archive-2026` | TEXT | External unique task identifier string |
| **Timestamp** | `timestamp` | `new-database`, `archive-2026` | TEXT | Task submission timestamp |
| **Labeler Name** | `labeler_name` | `new-database`, `archive-2026` | TEXT | Full name of task submitter |
| **National Id** | `national_id` | `new-database`, `archive-2026` | TEXT | Egyptian National ID (masked for non-supervisors) |
| **Task Link** | `task_link` | `new-database`, `archive-2026` | TEXT | Annotation tool URL |
| **Id** | `id` | All databases | INTEGER PK | Auto-incrementing database primary key |
| **Created At** | `created_at` | All databases | TEXT | ISO-8601 record creation timestamp |

---

## 4. High-Volume Scaling & Index Design (70,000 Rows/Month)

The system is engineered to handle **70,000 new rows monthly** (~840,000 rows annually) while maintaining sub-millisecond query execution.

### Indexing Strategy
To prevent full table scans and keep query latency flat regardless of table size:
- `idx_tasks_timestamp`: Composite B-tree index on `(timestamp DESC)` for dashboard chronology and date-range filtering.
- `idx_tasks_task_id`: Index on `(task_id)` for single-task lookups, deduplication, and status queries.
- `idx_tasks_labeler_ts`: Composite index on `(labeler_name, timestamp DESC)` for employee performance drilldown.
- `idx_tasks_queue_ts`: Composite index on `(queue_name, timestamp DESC)` for queue velocity and volume tracking.
- `idx_tasks_shift_ts`: Composite index on `(shift, timestamp DESC)` for shift comparison and floor analytics.
- `idx_tasks_qtc_ts`: Composite index on `(qtc_name, timestamp DESC)` for quality tracking controller oversight.
- `idx_tasks_updated`: Covering index on `(updated_at DESC, id DESC)` for fast delta synchronization.

### Pagination Architecture
Every list endpoint enforces strict pagination:
- `limit` parameter is bounded between 1 and 1000 (default: 100).
- Keyset / offset pagination prevents unbounded memory consumption in Cloudflare Worker isolates.
- Page 1 requests avoid running full `COUNT(*)` when row count is less than `limit`.

---

## 5. Environment Secrets & Cloudflare Configuration

Cloudflare Workers (both staging `meeg-secure-api-staging` and production `meeg-secure-api`) connect via encrypted secrets managed with `wrangler secret put`:

| Variable / Secret Name | Purpose | Target Database |
|:---|:---|:---|
| `TURSO_SHARED_URL` | Turso HTTP endpoint for shared auth & config | `meti-tasks` |
| `TURSO_SHARED_TOKEN` | Auth token for shared database | `meti-tasks` |
| `TURSO_ACTIVE_URL` | Turso HTTP endpoint for active task submissions | `new-database` |
| `TURSO_ACTIVE_TOKEN` | Auth token for active database | `new-database` |
| `TURSO_ARCHIVE_2025_URL` | Turso HTTP endpoint for 2025 archive | `archive-2025` |
| `TURSO_ARCHIVE_2025_TOKEN`| Auth token for 2025 archive | `archive-2025` |
| `TURSO_ARCHIVE_2026_URL` | Turso HTTP endpoint for 2026 archive | `archive-2026` |
| `TURSO_ARCHIVE_2026_TOKEN`| Auth token for 2026 archive | `archive-2026` |
| `SESSION_SECRET` | 32-byte cryptographic signing key for JWT tokens | Worker runtime |
| `SETUP_TOKEN` | Initial root admin setup authorization token | Worker runtime |
