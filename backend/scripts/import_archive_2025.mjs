/**
 * METI Task Tracker — Bulk Import Script for archive-2025
 * 
 * Imports historical 2025 tasks into Turso Cloud "archive-2025".
 * Maps all 15 business fields + source tracking metadata.
 */

import { createClient } from "@libsql/client/web";
import fs from "fs";
import path from "path";
import readline from "readline";

// 1. Resolve Environment Credentials
const envPath = fs.existsSync(".env") ? ".env" : (fs.existsSync("backend/.env") ? "backend/.env" : "../.env");
const lines = fs.readFileSync(envPath, "utf8").split("\n");
const env = {};
for (const line of lines) {
  const idx = line.indexOf("=");
  if (idx > 0) env[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
}

function normalizeTursoUrl(rawUrl) {
  if (!rawUrl) return "";
  let clean = String(rawUrl).trim();
  clean = clean.replace(/\/v2\/pipeline\/?$/, "").replace(/\/+$/, "");
  return clean;
}

const url = normalizeTursoUrl(env.TURSO_ARCHIVE_2025_URL);
const token = env.TURSO_ARCHIVE_2025_TOKEN;

if (!url || !token) {
  console.error("Missing TURSO_ARCHIVE_2025_URL or TURSO_ARCHIVE_2025_TOKEN in environment.");
  process.exit(1);
}

const client = createClient({ url, authToken: token });

// 2. Locate CSV File
const candidatePaths = [
  "C:/Users/Eslam/Downloads/Archive 2025 - Archive 2025.csv",
  "../Archive 2025 - Archive 2025.csv",
  "./Archive 2025 - Archive 2025.csv"
];

let csvPath = candidatePaths.find(p => fs.existsSync(p));
if (!csvPath) {
  console.error("Could not find Archive 2025 CSV file.");
  process.exit(1);
}
console.log(`Using CSV source: ${csvPath}`);

// 3. RFC-4180 CSV line parser
function parseCsvLine(line) {
  const result = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      result.push(cur.trim());
      cur = "";
    } else {
      cur += char;
    }
  }
  result.push(cur.trim());
  return result;
}

// 4. Batch Insertion Engine
const BATCH_SIZE = 250;
const IMPORT_BATCH_ID = `batch_2025_initial_${Date.now()}`;

async function runImport() {
  console.log("Checking current row count in archive-2025...");
  const initialCheck = await client.execute("SELECT COUNT(*) AS total FROM tasks");
  const initialCount = Number(initialCheck.rows[0].total);
  console.log(`Current row count in archive-2025: ${initialCount}`);

  if (initialCount > 0 && process.argv.includes("--clean")) {
    console.log("Cleaning existing tasks in archive-2025 as requested...");
    await client.execute("DELETE FROM tasks");
    console.log("Table tasks cleaned.");
  }

  console.log(`Starting bulk import with batch size ${BATCH_SIZE}...`);
  const fileStream = fs.createReadStream(csvPath, { encoding: "utf8" });
  const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity });

  let rowNumber = 0;
  let batch = [];
  let totalImported = 0;
  const startTime = Date.now();

  const insertSql = `INSERT INTO tasks (
    labelers_data_range,
    shift,
    unit,
    qtc_name,
    yubikey_email_numbers_only,
    pc_no_original,
    task_tybe,
    skipped_data_range,
    submissions_data_range,
    modality,
    fp_qa,
    queue,
    number_of_objects,
    hc_data_range,
    actual_id,
    source_sheet,
    source_row,
    import_batch
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

  for await (const line of rl) {
    if (!line || !line.trim()) continue;
    rowNumber++;

    // Skip header row
    if (rowNumber === 1) continue;

    const cols = parseCsvLine(line);

    // Map according to verified 15-column specification:
    // 0: Labelers Data Range
    // 1: Shift
    // 2: Unit
    // 3: QTC  Name
    // 4: Yubikey Email (Numbers only)
    // 5: PC No.(الاصل)
    // 6: Task Tybe
    // 7: Skipped Data Range
    // 12: Submissions Data Range
    // 13: Modality
    // 14: FP & QA
    // 15: QUEUE
    // 16: Number of Objects
    // 17: HC Data Range
    // 25: Actual ID
    const labelersDataRange = cols[0] || null;
    const shift = cols[1] || null;
    const unit = cols[2] || null;
    const qtcName = cols[3] || null;
    const yubikeyEmail = cols[4] || null;
    const pcNoOriginal = cols[5] || null;
    const taskTybe = cols[6] || null;
    const skippedDataRange = cols[7] || null;
    const submissionsDataRange = cols[12] || null;
    const modality = cols[13] || null;
    const fpQa = cols[14] || null;
    const queue = cols[15] || null;
    const rawObjects = cols[16];
    const numberOfObjects = (rawObjects && !isNaN(Number(rawObjects))) ? Number(rawObjects) : 0;
    const hcDataRange = cols[17] || null;
    const actualId = cols[25] || null;

    batch.push({
      sql: insertSql,
      args: [
        labelersDataRange,
        shift,
        unit,
        qtcName,
        yubikeyEmail,
        pcNoOriginal,
        taskTybe,
        skippedDataRange,
        submissionsDataRange,
        modality,
        fpQa,
        queue,
        numberOfObjects,
        hcDataRange,
        actualId,
        "Archive 2025",
        rowNumber,
        IMPORT_BATCH_ID
      ]
    });

    if (batch.length >= BATCH_SIZE) {
      await client.batch(batch, "write");
      totalImported += batch.length;
      batch = [];

      if (totalImported % 2500 === 0 || totalImported >= 50000) {
        const elapsedSec = ((Date.now() - startTime) / 1000).toFixed(1);
        const rate = (totalImported / (elapsedSec || 1)).toFixed(0);
        console.log(`[Import Progress] ${totalImported} rows committed (${elapsedSec}s elapsed, ~${rate} rows/s)...`);
      }
    }
  }

  // Insert remaining rows
  if (batch.length > 0) {
    await client.batch(batch, "write");
    totalImported += batch.length;
    batch = [];
  }

  const durationSec = ((Date.now() - startTime) / 1000).toFixed(2);
  console.log(`\nImport complete! Total rows imported: ${totalImported} in ${durationSec}s`);

  // Final Verification
  const verifyRes = await client.execute("SELECT COUNT(*) AS total FROM tasks");
  const finalCount = Number(verifyRes.rows[0].total);
  console.log(`Verified total count in archive-2025 tasks table: ${finalCount}`);

  const sample = await client.execute("SELECT id, actual_id, qtc_name, shift, modality, number_of_objects, source_row FROM tasks ORDER BY id ASC LIMIT 3");
  console.log("\nFirst 3 imported rows sample:");
  console.log(sample.rows);

  const sampleLast = await client.execute("SELECT id, actual_id, qtc_name, shift, modality, number_of_objects, source_row FROM tasks ORDER BY id DESC LIMIT 3");
  console.log("\nLast 3 imported rows sample:");
  console.log(sampleLast.rows);
}

runImport().catch(err => {
  console.error("Import failed:", err);
  process.exit(1);
});
