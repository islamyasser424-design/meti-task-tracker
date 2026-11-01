/**
 * Provision and Initialize the Three Turso Databases
 * 
 * 1. Active Database (new-database): Applies active_schema.sql (17 business fields + operational tables)
 * 2. Archive 2025 Database (archive-2025): Applies archive_2025_schema.sql (15 distinct business fields)
 * 3. Archive 2026 Database (archive-2026): Applies archive_2026_schema.sql (17 business fields)
 * 
 * Usage:
 *   node backend/scripts/init_turso_databases.mjs
 */

import fs from "node:fs";
import path from "node:path";
import { createClient } from "@libsql/client/web";

// Optional local .env loading
let localEnv = {};
try {
  const envPath = path.resolve(import.meta.dirname || ".", "../.env");
  if (fs.existsSync(envPath)) {
    const lines = fs.readFileSync(envPath, "utf-8").split("\n");
    for (const l of lines) {
      const match = l.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
      if (match) localEnv[match[1]] = match[2].trim().replace(/^['"]|['"]$/g, "");
    }
  }
} catch (e) {}

function getEnv(key) {
  return process.env[key] || localEnv[key] || "";
}

function normalizeUrl(url) {
  return (url || "").replace(/\/v2\/pipeline\/?$/, "").replace(/\/+$/, "");
}

async function runSqlBatch(client, sqlContent, dbName) {
  console.log(`\n[${dbName}] Applying schema...`);
  const cleanSql = sqlContent.replace(/--.*$/gm, "");
  const statements = cleanSql
    .split(";")
    .map(s => s.trim())
    .filter(s => s.length > 0);

  let applied = 0;
  for (const stmt of statements) {
    try {
      await client.execute(stmt);
      applied++;
    } catch (err) {
      if (!err.message.includes("already exists")) {
        console.warn(`[${dbName}] Statement warning: ${err.message}`);
      }
    }
  }
  console.log(`[${dbName}] Successfully executed ${applied} schema statements.`);
}

async function verifyTableStructure(client, dbName, tableName, expectedColsCount) {
  try {
    const info = await client.execute(`PRAGMA table_info(${tableName})`);
    const cols = info.rows.map(r => r.name);
    console.log(`[${dbName}] Table '${tableName}' columns (${cols.length}): ${cols.join(", ")}`);

    const countRes = await client.execute(`SELECT COUNT(*) as count FROM ${tableName}`);
    const count = countRes.rows[0]?.count || 0;
    console.log(`[${dbName}] Table '${tableName}' record count = ${count}`);
    if (count > 0) {
      console.warn(`[${dbName}] ATTENTION: Database is not empty (${count} rows found)!`);
    } else {
      console.log(`[${dbName}] VERIFIED: Database is clean and empty (Zero historical records).`);
    }
  } catch (e) {
    console.error(`[${dbName}] Verification error: ${e.message}`);
  }
}

async function main() {
  console.log("============================================================");
  console.log("METI Task Tracker — Turso Three-Database Provisioning Tool");
  console.log("============================================================");

  const activeUrl = normalizeUrl(getEnv("TURSO_ACTIVE_URL") || getEnv("TURSO_URL"));
  const activeToken = getEnv("TURSO_ACTIVE_TOKEN") || getEnv("TURSO_TOKEN");

  const arch2025Url = normalizeUrl(getEnv("TURSO_ARCHIVE_2025_URL"));
  const arch2025Token = getEnv("TURSO_ARCHIVE_2025_TOKEN");

  const arch2026Url = normalizeUrl(getEnv("TURSO_ARCHIVE_2026_URL"));
  const arch2026Token = getEnv("TURSO_ARCHIVE_2026_TOKEN");

  const schemasDir = path.resolve(import.meta.dirname || ".", "../schemas");
  const activeSchemaSql = fs.readFileSync(path.join(schemasDir, "active_schema.sql"), "utf-8");
  const arch2025SchemaSql = fs.readFileSync(path.join(schemasDir, "archive_2025_schema.sql"), "utf-8");
  const arch2026SchemaSql = fs.readFileSync(path.join(schemasDir, "archive_2026_schema.sql"), "utf-8");

  // 1. Initialize Active Database (new-database)
  if (activeUrl && activeToken) {
    console.log(`\nConnecting to Primary Active DB (${activeUrl.slice(0, 30)}...)...`);
    const activeClient = createClient({ url: activeUrl, authToken: activeToken });
    await runSqlBatch(activeClient, activeSchemaSql, "new-database");
    await verifyTableStructure(activeClient, "new-database", "task_submissions", 17);
  } else {
    console.warn("\n[SKIP] Primary Active DB credentials not supplied (TURSO_ACTIVE_URL / TURSO_ACTIVE_TOKEN).");
  }

  // 2. Initialize Archive 2025 Database (archive-2025)
  if (arch2025Url && arch2025Token) {
    console.log(`\nConnecting to Archive 2025 DB (${arch2025Url.slice(0, 30)}...)...`);
    const arch25Client = createClient({ url: arch2025Url, authToken: arch2025Token });
    await runSqlBatch(arch25Client, arch2025SchemaSql, "archive-2025");
    await verifyTableStructure(arch25Client, "archive-2025", "tasks", 15);
  } else {
    console.warn("\n[SKIP] Archive 2025 credentials not supplied (TURSO_ARCHIVE_2025_URL / TURSO_ARCHIVE_2025_TOKEN).");
  }

  // 3. Initialize Archive 2026 Database (archive-2026)
  if (arch2026Url && arch2026Token) {
    console.log(`\nConnecting to Archive 2026 DB (${arch2026Url.slice(0, 30)}...)...`);
    const arch26Client = createClient({ url: arch2026Url, authToken: arch2026Token });
    await runSqlBatch(arch26Client, arch2026SchemaSql, "archive-2026");
    await verifyTableStructure(arch26Client, "archive-2026", "tasks", 17);
  } else {
    console.warn("\n[SKIP] Archive 2026 credentials not supplied (TURSO_ARCHIVE_2026_URL / TURSO_ARCHIVE_2026_TOKEN).");
  }

  console.log("\n============================================================");
  console.log("Turso Database Schema Initialization Finished.");
  console.log("============================================================");
}

main().catch(err => {
  console.error("FATAL initialization error:", err);
  process.exit(1);
});
