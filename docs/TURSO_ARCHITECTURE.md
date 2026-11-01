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
- **Access Pattern**: Read-only historical analytics and audit reviews.
- **Schema**: Defined in `backend/schemas/archive_schema.sql`. Contains table `tasks` with index on `task_id`, `timestamp DESC`, `labeler_name`, `queue_name`, and `shift`.
- **Backward-Compatibility**: Includes view `archive_2025` aliasing table `tasks`.

### Database 2: `archive-2026`
- **Purpose**: Dedicated historical storage for tasks completed during calendar year 2026.
- **Access Pattern**: Read-only historical analytics and annual reports.
- **Schema**: Defined in `backend/schemas/archive_schema.sql`. Contains table `tasks` with index on `task_id`, `timestamp DESC`, `labeler_name`, `queue_name`, and `shift`.
- **Backward-Compatibility**: Includes view `archive_2026` aliasing table `tasks`.

### Database 3: `new-database` (Primary Active)
- **Purpose**: Active operational database. Receives all live task submissions from form and dashboard.
- **Access Pattern**: High-frequency read/write (inserts, status updates, user management, authentication sessions).
- **Schema**: Defined in `backend/schemas/active_schema.sql`.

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
