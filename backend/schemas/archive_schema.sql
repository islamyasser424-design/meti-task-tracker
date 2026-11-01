-- ============================================================
-- METI Task Tracker — Historical Archive Database Schema
-- Databases: archive-2025 and archive-2026 (Turso / LibSQL)
-- Optimized for read-only historical queries and annual reporting
-- ============================================================

-- Primary Historical Tasks Table
CREATE TABLE IF NOT EXISTS tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  timestamp TEXT,
  shift TEXT,
  unit TEXT,
  pc_no TEXT,
  labeler_name TEXT,
  national_id TEXT,
  qtc_shift TEXT,
  yubikey_email TEXT,
  qtc_name TEXT,
  stage TEXT,
  task_link TEXT,
  task_id TEXT,
  pass TEXT,
  modality TEXT,
  queue_name TEXT,
  object_count INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now')),
  source TEXT
);

-- Read-Optimized Indexes
CREATE INDEX IF NOT EXISTS idx_arch_task_id ON tasks(task_id);
CREATE INDEX IF NOT EXISTS idx_arch_timestamp ON tasks(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_arch_labeler ON tasks(labeler_name);
CREATE INDEX IF NOT EXISTS idx_arch_queue ON tasks(queue_name);
CREATE INDEX IF NOT EXISTS idx_arch_shift ON tasks(shift);

-- Backward-Compatibility Views
CREATE VIEW IF NOT EXISTS archive_2025 AS SELECT * FROM tasks;
CREATE VIEW IF NOT EXISTS archive_2026 AS SELECT * FROM tasks;
