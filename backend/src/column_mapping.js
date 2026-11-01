/**
 * METI Task Tracker — Authoritative Column Mapping Layer
 * 
 * Provides explicit, documented bi-directional mapping between:
 * 1. Original Business Field Names (as supplied by stakeholder specification)
 * 2. Internal SQL Column Names (safe snake_case for SQLite / Turso)
 * 3. Backend API Properties
 * 4. Google Sheets Column Names
 */

// ============================================================
// 1. ARCHIVE-2025 MAPPING SPECIFICATION (15 Business Fields)
// ============================================================
export const ARCHIVE_2025_COLUMNS = [
  {
    businessName: "Labelers Data Range",
    sqlColumn: "labelers_data_range",
    type: "TEXT",
    description: "Date range or cohort grouping of task labelers in 2025"
  },
  {
    businessName: "Shift",
    sqlColumn: "shift",
    type: "TEXT",
    description: "Operational working shift (Morning, Night, etc.)"
  },
  {
    businessName: "Unit",
    sqlColumn: "unit",
    type: "TEXT",
    description: "Floor / Department / Operational unit"
  },
  {
    businessName: "QTC  Name",
    sqlColumn: "qtc_name",
    type: "TEXT",
    description: "Quality Tracking Controller supervisor name"
  },
  {
    businessName: "Yubikey Email (Numbers only)",
    sqlColumn: "yubikey_email_numbers_only",
    type: "TEXT",
    description: "Numeric-only YubiKey identifier string"
  },
  {
    businessName: "PC No.(الاصل)",
    sqlColumn: "pc_no_original",
    type: "TEXT",
    description: "Original workstation computer number / identifier"
  },
  {
    businessName: "Task Tybe",
    sqlColumn: "task_tybe",
    type: "TEXT",
    description: "Intentional spelling: 2025 task classification type"
  },
  {
    businessName: "Skipped Data Range",
    sqlColumn: "skipped_data_range",
    type: "TEXT",
    description: "Record range of skipped or bypassed tasks"
  },
  {
    businessName: "Submissions Data Range",
    sqlColumn: "submissions_data_range",
    type: "TEXT",
    description: "Submission grouping or batch data range"
  },
  {
    businessName: "Modality",
    sqlColumn: "modality",
    type: "TEXT",
    description: "Annotation modality (2D Bounding Box, 3D Lidar, etc.)"
  },
  {
    businessName: "FP & QA",
    sqlColumn: "fp_qa",
    type: "TEXT",
    description: "First Pass / Quality Assurance verification state"
  },
  {
    businessName: "QUEUE",
    sqlColumn: "queue",
    type: "TEXT",
    description: "Target queue name"
  },
  {
    businessName: "Number of Objects",
    sqlColumn: "number_of_objects",
    type: "INTEGER",
    description: "Annotated object count in 2025 records"
  },
  {
    businessName: "HC Data Range",
    sqlColumn: "hc_data_range",
    type: "TEXT",
    description: "Headcount or Historical Check data range"
  },
  {
    businessName: "Actual ID",
    sqlColumn: "actual_id",
    type: "TEXT",
    description: "Actual source identifier (distinct from Task ID or internal DB ID)"
  }
];

// ============================================================
// 2. ARCHIVE-2026 & NEW-DATABASE MAPPING SPECIFICATION (17 Business Fields)
// ============================================================
export const ARCHIVE_2026_AND_ACTIVE_COLUMNS = [
  {
    businessName: "Timestamp",
    sqlColumn: "timestamp",
    type: "TEXT",
    description: "Submission date and time timestamp"
  },
  {
    businessName: "Shift",
    sqlColumn: "shift",
    type: "TEXT",
    description: "Operational shift (Morning, Night)"
  },
  {
    businessName: "Unit",
    sqlColumn: "unit",
    type: "TEXT",
    description: "Floor / Room / Operational unit"
  },
  {
    businessName: "QTC  Name",
    sqlColumn: "qtc_name",
    type: "TEXT",
    description: "Quality Tracking Controller name"
  },
  {
    businessName: "Yubikey Email",
    sqlColumn: "yubikey_email",
    type: "TEXT",
    description: "Assigned YubiKey enterprise email"
  },
  {
    businessName: "Labeler Name",
    sqlColumn: "labeler_name",
    type: "TEXT",
    description: "Full name of annotating labeler"
  },
  {
    businessName: "National Id",
    sqlColumn: "national_id",
    type: "TEXT",
    description: "14-digit Egyptian National Identification Number"
  },
  {
    businessName: "Pc No",
    sqlColumn: "pc_no",
    type: "TEXT",
    description: "Workstation terminal ID (e.g. PC-101)"
  },
  {
    businessName: "Modality",
    sqlColumn: "modality",
    type: "TEXT",
    description: "Task modality category"
  },
  {
    businessName: "Queue Name",
    sqlColumn: "queue_name",
    type: "TEXT",
    description: "Name of production queue"
  },
  {
    businessName: "Task Link",
    sqlColumn: "task_link",
    type: "TEXT",
    description: "Direct URL link to annotation task"
  },
  {
    businessName: "Task ID",
    sqlColumn: "task_id",
    type: "TEXT",
    description: "External Task identifier string"
  },
  {
    businessName: "Object Count",
    sqlColumn: "object_count",
    type: "INTEGER",
    description: "Total count of labeled objects"
  },
  {
    businessName: "Pass",
    sqlColumn: "pass",
    type: "TEXT",
    description: "Workflow pass: FP (First Pass) or QA (Quality Assurance)"
  },
  {
    businessName: "Stage",
    sqlColumn: "stage",
    type: "TEXT",
    description: "Production lifecycle stage"
  },
  {
    businessName: "Id",
    sqlColumn: "id",
    type: "INTEGER PRIMARY KEY",
    description: "Unique auto-incrementing database primary key"
  },
  {
    businessName: "Created At",
    sqlColumn: "created_at",
    type: "TEXT",
    description: "Record creation ISO timestamp"
  }
];

/**
 * Maps raw SQL row from archive-2025 to an object containing:
 * 1. Exact 15 original business field names as requested
 * 2. Internal SQL snake_case names
 * 3. Compatibility accessors for UI analytics without breaking changes
 */
export function formatArchive2025Row(row) {
  if (!row) return null;
  const out = { ...row };

  // Set all 15 business names explicitly
  for (const col of ARCHIVE_2025_COLUMNS) {
    if (row[col.sqlColumn] !== undefined) {
      out[col.businessName] = row[col.sqlColumn];
    }
  }

  // Non-destructive compatibility aliases for UI dashboards
  if (out.task_id === undefined) out.task_id = row.actual_id || row["Actual ID"] || "";
  if (out.queue_name === undefined) out.queue_name = row.queue || row["QUEUE"] || "";
  if (out.object_count === undefined) out.object_count = row.number_of_objects !== undefined ? row.number_of_objects : (row["Number of Objects"] || 0);
  if (out.pass === undefined) out.pass = row.fp_qa || row["FP & QA"] || "";
  if (out.pc_no === undefined) out.pc_no = row.pc_no_original || row["PC No.(الاصل)"] || "";
  if (out.yubikey_email === undefined) out.yubikey_email = row.yubikey_email_numbers_only || row["Yubikey Email (Numbers only)"] || "";
  if (out.stage === undefined) out.stage = row.task_tybe || row["Task Tybe"] || "";
  if (out.qtc_shift === undefined) out.qtc_shift = row.shift || "";
  if (out.source === undefined) out.source = "Archive 2025";

  return out;
}

/**
 * Maps raw SQL row from archive-2026 or new-database to an object containing:
 * 1. Exact 17 original business field names as requested
 * 2. Internal SQL snake_case names
 */
export function formatTaskRow(row) {
  if (!row) return null;
  const out = { ...row };

  // Set all 17 business names explicitly
  for (const col of ARCHIVE_2026_AND_ACTIVE_COLUMNS) {
    if (row[col.sqlColumn] !== undefined) {
      out[col.businessName] = row[col.sqlColumn];
    }
  }

  // Non-destructive compatibility alias for legacy UI consumers
  if (out.qtc_shift === undefined) out.qtc_shift = row.shift || "";

  return out;
}
