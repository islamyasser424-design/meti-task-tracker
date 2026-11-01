-- MEEG High-Performance Unified Schema with Authoritative Business Column Definitions

-- 1. Active Task Submissions (17 Business Fields)
CREATE TABLE IF NOT EXISTS task_submissions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,      -- 16. "Id"
  timestamp TEXT,                           -- 1. "Timestamp"
  shift TEXT,                               -- 2. "Shift"
  unit TEXT,                                -- 3. "Unit"
  qtc_name TEXT,                            -- 4. "QTC  Name"
  yubikey_email TEXT,                       -- 5. "Yubikey Email"
  labeler_name TEXT,                        -- 6. "Labeler Name"
  national_id TEXT,                         -- 7. "National Id"
  pc_no TEXT,                               -- 8. "Pc No"
  modality TEXT,                            -- 9. "Modality"
  queue_name TEXT,                          -- 10. "Queue Name"
  task_link TEXT,                           -- 11. "Task Link"
  task_id TEXT,                             -- 12. "Task ID"
  object_count INTEGER DEFAULT 0,           -- 13. "Object Count"
  pass TEXT,                                -- 14. "Pass"
  stage TEXT,                               -- 15. "Stage"
  created_at TEXT DEFAULT (datetime('now')),-- 17. "Created At"
  updated_at TEXT DEFAULT (datetime('now')),
  source TEXT DEFAULT 'Live',
  submission_key TEXT UNIQUE
);

-- 2. Archive 2025 (15 Distinct Business Fields)
CREATE TABLE IF NOT EXISTS archive_2025 (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  labelers_data_range TEXT,            -- 1. "Labelers Data Range"
  shift TEXT,                          -- 2. "Shift"
  unit TEXT,                           -- 3. "Unit"
  qtc_name TEXT,                       -- 4. "QTC  Name"
  yubikey_email_numbers_only TEXT,     -- 5. "Yubikey Email (Numbers only)"
  pc_no_original TEXT,                 -- 6. "PC No.(الاصل)"
  task_tybe TEXT,                      -- 7. "Task Tybe" (intentional spelling)
  skipped_data_range TEXT,             -- 8. "Skipped Data Range"
  submissions_data_range TEXT,         -- 9. "Submissions Data Range"
  modality TEXT,                       -- 10. "Modality"
  fp_qa TEXT,                          -- 11. "FP & QA"
  queue TEXT,                          -- 12. "QUEUE"
  number_of_objects INTEGER DEFAULT 0, -- 13. "Number of Objects"
  hc_data_range TEXT,                  -- 14. "HC Data Range"
  actual_id TEXT,                      -- 15. "Actual ID"
  created_at TEXT DEFAULT (datetime('now')),
  source TEXT DEFAULT 'Archive 2025'
);

-- 3. Archive 2026 (17 Business Fields)
CREATE TABLE IF NOT EXISTS archive_2026 (
  id INTEGER PRIMARY KEY AUTOINCREMENT,      -- 16. "Id"
  timestamp TEXT,                           -- 1. "Timestamp"
  shift TEXT,                               -- 2. "Shift"
  unit TEXT,                                -- 3. "Unit"
  qtc_name TEXT,                            -- 4. "QTC  Name"
  yubikey_email TEXT,                       -- 5. "Yubikey Email"
  labeler_name TEXT,                        -- 6. "Labeler Name"
  national_id TEXT,                         -- 7. "National Id"
  pc_no TEXT,                               -- 8. "Pc No"
  modality TEXT,                            -- 9. "Modality"
  queue_name TEXT,                          -- 10. "Queue Name"
  task_link TEXT,                           -- 11. "Task Link"
  task_id TEXT,                             -- 12. "Task ID"
  object_count INTEGER DEFAULT 0,           -- 13. "Object Count"
  pass TEXT,                                -- 14. "Pass"
  stage TEXT,                               -- 15. "Stage"
  created_at TEXT DEFAULT (datetime('now')),-- 17. "Created At"
  source TEXT DEFAULT 'Archive 2026'
);

-- 4. Users & Authentication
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

-- 5. Operational Tables
CREATE TABLE IF NOT EXISTS custom_queues (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT UNIQUE NOT NULL,
  highlight INTEGER DEFAULT 0,
  is_hidden INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS custom_qtc (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  shift TEXT NOT NULL,
  role TEXT DEFAULT 'QTC',
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS deleted_tasks (
  task_id TEXT PRIMARY KEY,
  deleted_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sync_meta (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  last_sync_time TEXT,
  new_rows_count INTEGER DEFAULT 0,
  updated_rows_count INTEGER DEFAULT 0,
  status TEXT DEFAULT 'idle',
  error_message TEXT DEFAULT ''
);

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

CREATE TABLE IF NOT EXISTS sync_lock (
  lock_name TEXT PRIMARY KEY,
  locked_by TEXT NOT NULL,
  acquired_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS activity_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  action TEXT NOT NULL,
  user_id INTEGER,
  username TEXT,
  details TEXT,
  ip_address TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_users_username ON dashboard_users(username);
CREATE INDEX IF NOT EXISTS idx_tasks_task_id ON task_submissions(task_id);
CREATE INDEX IF NOT EXISTS idx_tasks_timestamp ON task_submissions(timestamp);
CREATE INDEX IF NOT EXISTS idx_tasks_updated_at ON task_submissions(updated_at, id);
CREATE INDEX IF NOT EXISTS idx_tasks_labeler ON task_submissions(labeler_name);
CREATE INDEX IF NOT EXISTS idx_tasks_shift ON task_submissions(shift);
CREATE INDEX IF NOT EXISTS idx_tasks_queue ON task_submissions(queue_name);
CREATE INDEX IF NOT EXISTS idx_tasks_source ON task_submissions(source);
CREATE INDEX IF NOT EXISTS idx_tasks_pass ON task_submissions(pass);
CREATE INDEX IF NOT EXISTS idx_tasks_modality ON task_submissions(modality);
CREATE INDEX IF NOT EXISTS idx_a25_actual_id ON archive_2025(actual_id);
CREATE INDEX IF NOT EXISTS idx_a26_task_id ON archive_2026(task_id);
CREATE INDEX IF NOT EXISTS idx_logs_created ON activity_logs(created_at DESC);
