-- ============================================================
-- METI Task Tracker — Authoritative Schema for archive-2026
-- Database: archive-2026 (Turso / LibSQL)
-- Preserves the exact 17 business fields specified by stakeholders
-- ============================================================

CREATE TABLE IF NOT EXISTS tasks (
  -- 16. "Id" (Database Primary Key)
  id INTEGER PRIMARY KEY AUTOINCREMENT,

  -- Required Business Fields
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

  -- Technical metadata
  source TEXT DEFAULT 'Archive 2026'
);

-- Backward-Compatibility View
CREATE VIEW IF NOT EXISTS archive_2026 AS SELECT * FROM tasks;

-- Read-Optimized Indexes
CREATE INDEX IF NOT EXISTS idx_a26_task_id ON tasks(task_id);
CREATE INDEX IF NOT EXISTS idx_a26_timestamp ON tasks(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_a26_labeler ON tasks(labeler_name);
CREATE INDEX IF NOT EXISTS idx_a26_queue ON tasks(queue_name);
CREATE INDEX IF NOT EXISTS idx_a26_shift ON tasks(shift);
CREATE INDEX IF NOT EXISTS idx_a26_qtc ON tasks(qtc_name);
CREATE INDEX IF NOT EXISTS idx_a26_pass ON tasks(pass);
