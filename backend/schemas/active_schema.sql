-- ============================================================
-- METI Task Tracker — Primary Active Database Schema
-- Database: new-database (Turso / LibSQL)
-- Target Volume: ~70,000 rows/month (840,000 rows/year)
-- Preserves the exact 17 business fields specified by stakeholders
-- ============================================================

-- 1. Primary Task Submissions Table
CREATE TABLE IF NOT EXISTS task_submissions (
  -- 16. "Id" (Database Primary Key)
  id INTEGER PRIMARY KEY AUTOINCREMENT,

  -- Required 17 Business Fields
  timestamp TEXT,                   -- 1. "Timestamp"
  shift TEXT,                       -- 2. "Shift"
  unit TEXT,                        -- 3. "Unit"
  qtc_name TEXT,                    -- 4. "QTC  Name" (two spaces in business spec)
  yubikey_email TEXT,               -- 5. "Yubikey Email"
  labeler_name TEXT,                -- 6. "Labeler Name"
  national_id TEXT,                 -- 7. "National Id"
  pc_no TEXT,                       -- 8. "Pc No"
  modality TEXT,                    -- 9. "Modality"
  queue_name TEXT,                  -- 10. "Queue Name"
  task_link TEXT,                   -- 11. "Task Link"
  task_id TEXT,                     -- 12. "Task ID" (external task identifier)
  object_count INTEGER DEFAULT 0,   -- 13. "Object Count"
  pass TEXT,                        -- 14. "Pass" (FP or QA)
  stage TEXT,                       -- 15. "Stage"
  created_at TEXT DEFAULT (datetime('now')), -- 17. "Created At"

  -- Technical metadata for operations & deduplication
  updated_at TEXT DEFAULT (datetime('now')),
  source TEXT DEFAULT 'Live',
  submission_key TEXT UNIQUE
);

-- View aliasing task_submissions to tasks for universal SQL compatibility
CREATE VIEW IF NOT EXISTS tasks AS SELECT * FROM task_submissions;

-- Compound and covering indexes designed for sub-millisecond lookups at 800k+ rows
CREATE INDEX IF NOT EXISTS idx_tasks_timestamp ON task_submissions(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_tasks_task_id ON task_submissions(task_id);
CREATE INDEX IF NOT EXISTS idx_tasks_labeler_ts ON task_submissions(labeler_name, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_tasks_queue_ts ON task_submissions(queue_name, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_tasks_shift_ts ON task_submissions(shift, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_tasks_qtc_ts ON task_submissions(qtc_name, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_tasks_updated ON task_submissions(updated_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_tasks_source ON task_submissions(source);
CREATE INDEX IF NOT EXISTS idx_tasks_pass ON task_submissions(pass);
CREATE INDEX IF NOT EXISTS idx_tasks_modality ON task_submissions(modality);

-- 2. Users & Authentication (Role-Based Access Control)
CREATE TABLE IF NOT EXISTS dashboard_users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE NOT NULL,
  password TEXT NOT NULL,
  full_name TEXT,
  role TEXT DEFAULT 'labeler',
  created_at TEXT DEFAULT (datetime('now')),
  allowed_pages TEXT DEFAULT '',
  status TEXT DEFAULT 'active',
  recovery_pin TEXT,
  reset_status TEXT DEFAULT 'none',
  reset_code TEXT DEFAULT '',
  reset_requested_at TEXT DEFAULT '',
  email TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username ON dashboard_users(username);
CREATE INDEX IF NOT EXISTS idx_users_status ON dashboard_users(status);

-- 3. Operational Custom Queues
CREATE TABLE IF NOT EXISTS custom_queues (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT UNIQUE NOT NULL,
  highlight INTEGER DEFAULT 0,
  is_hidden INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_queues_name ON custom_queues(name);

-- 4. Operational Custom QTC Roster
CREATE TABLE IF NOT EXISTS custom_qtc (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  shift TEXT NOT NULL,
  role TEXT DEFAULT 'QTC',
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_qtc_shift ON custom_qtc(shift, name);

-- 5. Distributed Synchronization Lock
CREATE TABLE IF NOT EXISTS sync_lock (
  lock_name TEXT PRIMARY KEY,
  locked_by TEXT NOT NULL,
  acquired_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

-- 6. Incremental Synchronization Checkpoints
CREATE TABLE IF NOT EXISTS sync_checkpoints (
  source_id TEXT PRIMARY KEY,
  spreadsheet_id TEXT NOT NULL,
  gid TEXT DEFAULT '0',
  last_synced_row INTEGER DEFAULT 0,
  last_synced_timestamp TEXT,
  last_synced_fingerprint TEXT,
  total_source_rows INTEGER DEFAULT 0,
  status TEXT DEFAULT 'idle',
  error_message TEXT DEFAULT '',
  consecutive_failures INTEGER DEFAULT 0,
  last_attempt_at TEXT,
  last_success_at TEXT,
  updated_at TEXT DEFAULT (datetime('now'))
);

-- 7. High-Level Synchronization Metadata
CREATE TABLE IF NOT EXISTS sync_meta (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  last_sync_time TEXT,
  new_rows_count INTEGER DEFAULT 0,
  updated_rows_count INTEGER DEFAULT 0,
  status TEXT DEFAULT 'idle',
  error_message TEXT DEFAULT ''
);

-- 8. Permanent Soft-Deletion Tracking (Tombstones)
CREATE TABLE IF NOT EXISTS deleted_tasks (
  task_id TEXT PRIMARY KEY,
  deleted_at TEXT DEFAULT (datetime('now'))
);

-- 9. Administrative Audit and Activity Logs
CREATE TABLE IF NOT EXISTS activity_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  action TEXT NOT NULL,
  user_id INTEGER,
  username TEXT,
  details TEXT,
  ip_address TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_logs_created ON activity_logs(created_at DESC);
