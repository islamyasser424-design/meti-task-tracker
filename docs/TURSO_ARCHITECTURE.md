# METI Task Tracker — Turso Database Architecture & Scaling Guide

## 1. Architecture Overview

METI Task Tracker employs a distributed multi-database architecture backed by **Turso (LibSQL)** and **Cloudflare Workers**. The database layer is segmented into three distinct databases to ensure isolation, optimal query performance, and predictable scaling under high task volume.

```
+-------------------------------------------------------------+
|               Cloudflare Workers API Gateway                |
|                    (backend/src/index.js)                   |
+------------------------------+------------------------------+
                               |
                   +-----------+-----------+
                   |  Central DB Connector |
                   |   (backend/src/db.js) |
                   +-----+-----+-----+-----+
                         |     |     |
         +---------------+     |     +---------------+
         |                     |                     |
         v                     v                     v
+------------------+  +------------------+  +------------------+
|   new-database   |  |   archive-2025   |  |   archive-2026   |
| (Primary Active) |  | (Historical 2025)|  | (Historical 2026)|
+------------------+  +------------------+  +------------------+
| - task_submissions| | - tasks          |  | - tasks          |
| - dashboard_users|  | - archive_2025   |  | - archive_2026   |
| - custom_queues  |  |   (view)         |  |   (view)         |
| - custom_qtc     |  |                  |  |                  |
| - sync_lock      |  |                  |  |                  |
| - sync_checkpoint|  |                  |  |                  |
| - activity_logs  |  |                  |  |                  |
+------------------+  +------------------+  +------------------+
```

## 2. Database Specifications

### Database 1: `archive-2025`
- **Purpose**: Dedicated historical storage for tasks completed during calendar year 2025.
- **Access Pattern**: Read-only historical analytics and audit reviews at runtime. Starts with 0 records.
- **Schema**: Defined in `backend/schemas/archive_2025_schema.sql`. Contains table `tasks` and backward-compatible view `archive_2025`.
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
  15. `Actual ID` (`actual_id` TEXT - distinct from Task ID)
- **Technical Columns**: `id` (INTEGER PRIMARY KEY), `created_at` (TEXT), `source` (TEXT).

### Database 2: `archive-2026`
- **Purpose**: Dedicated historical storage for tasks completed during calendar year 2026.
- **Access Pattern**: Read-only historical analytics and annual reports at runtime. Starts with 0 records.
- **Schema**: Defined in `backend/schemas/archive_2026_schema.sql`. Contains table `tasks` and backward-compatible view `archive_2026`.
- **Business Columns (Exact 17 Fields)**:
  1. `Timestamp` (`timestamp` TEXT)
  2. `Shift` (`shift` TEXT)
  3. `Unit` (`unit` TEXT)
  4. `QTC  Name` (`qtc_name` TEXT)
  5. `Yubikey Email` (`yubikey_email` TEXT)
  6. `Labeler Name` (`labeler_name` TEXT)
  7. `National Id` (`national_id` TEXT)
  8. `Pc No` (`pc_no` TEXT)
  9. `Modality` (`modality` TEXT)
  10. `Queue Name` (`queue_name` TEXT)
  11. `Task Link` (`task_link` TEXT)
  12. `Task ID` (`task_id` TEXT)
  13. `Object Count` (`object_count` INTEGER)
  14. `Pass` (`pass` TEXT)
  15. `Stage` (`stage` TEXT)
  16. `Id` (`id` INTEGER PRIMARY KEY)
  17. `Created At` (`created_at` TEXT)
- **Technical Columns**: `source` (TEXT).

### Database 3: `new-database` (Primary Active)
- **Purpose**: Active operational database. Receives all live task submissions from form and dashboard.
- **Access Pattern**: High-frequency read/write (inserts, status updates, user management, authentication sessions). Starts with 0 task records.
- **Schema**: Defined in `backend/schemas/active_schema.sql`. Contains `task_submissions` (with view `tasks`) and operational tables.
- **Business Columns (Exact 17 Fields)**: Same 17 fields as `archive-2026`.
- **Operational Tables**:
  - `dashboard_users`: User credentials (PBKDF2-SHA256 hashed), roles, status.
  - `custom_queues`: Custom queue definitions, highlights, visibility.
  - `custom_qtc`: Quality controller supervisor registry.
  - `sync_lock`: Distributed concurrency lock for Google Sheets sync.
  - `sync_checkpoints`: Checkpoints for incremental delta sync.
  - `sync_meta`: Last sync timestamps and operational telemetry.
  - `deleted_tasks`: Tombstone table for keyset deletion tracking.
  - `activity_logs`: Audit trail for user and administrative actions.

## 2.1 Authoritative Business Column Mapping Table

| Original Business Name | Internal SQL Column | Database Target | Type | Semantic Role & Notes |
|:---|:---|:---|:---|:---|
| **Labelers Data Range** | `labelers_data_range` | `archive-2025` | TEXT | Labeler cohort / batch range (2025 only) |
| **Shift** | `shift` | All 3 | TEXT | Working shift: Morning, Night, etc. |
| **Unit** | `unit` | All 3 | TEXT | Floor / department / room unit |
| **QTC  Name** | `qtc_name` | All 3 | TEXT | Quality Tracking Controller name |
| **Yubikey Email (Numbers only)** | `yubikey_email_numbers_only` | `archive-2025` | TEXT | Numeric YubiKey identifier string |
| **Yubikey Email** | `yubikey_email` | `archive-2026`, `new-database` | TEXT | Enterprise YubiKey email address |
| **PC No.(الاصل)** | `pc_no_original` | `archive-2025` | TEXT | Original workstation terminal ID |
| **Pc No** | `pc_no` | `archive-2026`, `new-database` | TEXT | Workstation terminal ID (e.g. PC-101) |
| **Task Tybe** | `task_tybe` | `archive-2025` | TEXT | Intentional spelling from 2025 source |
| **Stage** | `stage` | `archive-2026`, `new-database` | TEXT | Production lifecycle stage (Stage 1, etc.) |
| **Skipped Data Range** | `skipped_data_range` | `archive-2025` | TEXT | Range of bypassed / skipped items |
| **Submissions Data Range** | `submissions_data_range` | `archive-2025` | TEXT | Submission batch grouping range |
| **Modality** | `modality` | All 3 | TEXT | Annotation modality (Lidar, 2D Box, Lane, etc.) |
| **FP & QA** | `fp_qa` | `archive-2025` | TEXT | Quality verification state (2025 only) |
| **Pass** | `pass` | `archive-2026`, `new-database` | TEXT | Task pass: FP (First Pass) or QA |
| **QUEUE** | `queue` | `archive-2025` | TEXT | Target queue classification |
| **Queue Name** | `queue_name` | `archive-2026`, `new-database` | TEXT | Target queue name |
| **Number of Objects** | `number_of_objects` | `archive-2025` | INTEGER | Labeled object count (2025 only) |
| **Object Count** | `object_count` | `archive-2026`, `new-database` | INTEGER | Labeled object count |
| **HC Data Range** | `hc_data_range` | `archive-2025` | TEXT | Historical check / headcount range |
| **Actual ID** | `actual_id` | `archive-2025` | TEXT | Actual source ID (distinct from Task ID) |
| **Task ID** | `task_id` | `archive-2026`, `new-database` | TEXT | External unique task identifier string |
| **Timestamp** | `timestamp` | `archive-2026`, `new-database` | TEXT | Task submission timestamp |
| **Labeler Name** | `labeler_name` | `archive-2026`, `new-database` | TEXT | Full name of task submitter |
| **National Id** | `national_id` | `archive-2026`, `new-database` | TEXT | Egyptian National ID (masked for non-supervisors) |
| **Task Link** | `task_link` | `archive-2026`, `new-database` | TEXT | Annotation tool URL |
| **Id** | `id` | All 3 | INTEGER PK | Auto-incrementing database primary key |
| **Created At** | `created_at` | All 3 | TEXT | ISO-8601 record creation timestamp |

## 3. High-Volume Scaling & Index Design (70,000 Rows/Month)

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

## 4. Initial Provisioning & Safe Admin Setup

### Initializing Schemas
Run the automated initialization script:
```bash
node backend/scripts/init_turso_databases.mjs
```
This applies `active_schema.sql` to `new-database` and `archive_schema.sql` to `archive-2025` and `archive-2026`.

### Creating the Root Super Admin
```bash
ADMIN_USERNAME="admin" ADMIN_PASSWORD="<YourSecurePassword>" ADMIN_FULL_NAME="Super Administrator" node backend/scripts/setup_admin.mjs
```
The password is cryptographically hashed with PBKDF2-SHA256 (100,000 rounds) and a 16-byte cryptographically secure random salt. Zero credentials are committed to Git.
