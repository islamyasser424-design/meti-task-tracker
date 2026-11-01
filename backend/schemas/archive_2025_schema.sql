-- ============================================================
-- METI Task Tracker — Authoritative Schema for archive-2025
-- Database: archive-2025 (Turso / LibSQL)
-- Preserves the exact 15 business fields specified by stakeholders
-- ============================================================

CREATE TABLE IF NOT EXISTS tasks (
  -- Technical Primary Key
  id INTEGER PRIMARY KEY AUTOINCREMENT,

  -- 15 Required Business Fields
  labelers_data_range TEXT,            -- 1. "Labelers Data Range"
  shift TEXT,                          -- 2. "Shift"
  unit TEXT,                           -- 3. "Unit"
  qtc_name TEXT,                       -- 4. "QTC  Name" (two spaces in business spec)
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
  actual_id TEXT,                      -- 15. "Actual ID" (distinct from internal ID)

  -- Technical metadata
  created_at TEXT DEFAULT (datetime('now')),
  source TEXT DEFAULT 'Archive 2025'
);

-- Backward-Compatibility View
CREATE VIEW IF NOT EXISTS archive_2025 AS SELECT * FROM tasks;

-- Read-Optimized Indexes
CREATE INDEX IF NOT EXISTS idx_a25_actual_id ON tasks(actual_id);
CREATE INDEX IF NOT EXISTS idx_a25_shift ON tasks(shift);
CREATE INDEX IF NOT EXISTS idx_a25_queue ON tasks(queue);
CREATE INDEX IF NOT EXISTS idx_a25_modality ON tasks(modality);
CREATE INDEX IF NOT EXISTS idx_a25_qtc ON tasks(qtc_name);
CREATE INDEX IF NOT EXISTS idx_a25_fp_qa ON tasks(fp_qa);
