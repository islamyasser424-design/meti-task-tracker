/**
 * Centralized Multi-Database Turso (LibSQL) Service
 * 
 * Manages connections and parameterized queries across three isolated Turso databases:
 * 1. Active Database ("active" / new-database): Users, auth, live tasks, operational configs, sync
 * 2. Archive 2025 ("archive_2025" / archive-2025): Read-optimized historical storage for 2025
 * 3. Archive 2026 ("archive_2026" / archive-2026): Read-optimized historical storage for 2026
 * 
 * Powered by @libsql/client/web for 100% Cloudflare Workers edge compatibility.
 */

import { createClient } from "@libsql/client/web";

// In-memory cache for client instances per worker isolate
const clientCache = new Map();

/**
 * Normalizes Turso database URLs.
 * Strips legacy HTTP endpoint suffixes like /v2/pipeline if present.
 */
function normalizeTursoUrl(rawUrl) {
  if (!rawUrl) return "";
  let clean = String(rawUrl).trim();
  clean = clean.replace(/\/v2\/pipeline\/?$/, "").replace(/\/+$/, "");
  return clean;
}

/**
 * Resolves database credentials from Worker environment based on target.
 */
export function getDatabaseCredentials(env, target = "active") {
  if (!env) return null;

  switch (target) {
    case "shared": {
      const url = normalizeTursoUrl(env.TURSO_SHARED_URL || env.TURSO_URL);
      const token = env.TURSO_SHARED_TOKEN || env.TURSO_TOKEN;
      return url && token ? { url, token, target: "shared" } : null;
    }
    case "archive_2025": {
      const url = normalizeTursoUrl(env.TURSO_ARCHIVE_2025_URL);
      const token = env.TURSO_ARCHIVE_2025_TOKEN;
      return url && token ? { url, token, target: "archive_2025" } : null;
    }
    case "archive_2026": {
      const url = normalizeTursoUrl(env.TURSO_ARCHIVE_2026_URL);
      const token = env.TURSO_ARCHIVE_2026_TOKEN;
      return url && token ? { url, token, target: "archive_2026" } : null;
    }
    case "active":
    default: {
      const url = normalizeTursoUrl(env.TURSO_ACTIVE_URL || env.TURSO_URL);
      const token = env.TURSO_ACTIVE_TOKEN || env.TURSO_TOKEN;
      return url && token ? { url, token, target: "active" } : null;
    }
  }
}

/**
 * Gets or creates a cached LibSQL client instance.
 */
export function getClient(env, target = "active") {
  const creds = getDatabaseCredentials(env, target);
  if (!creds) return null;

  const cacheKey = `${creds.target}:${creds.url}:${creds.token.slice(-10)}`;
  if (clientCache.has(cacheKey)) {
    return clientCache.get(cacheKey);
  }

  const client = createClient({
    url: creds.url,
    authToken: creds.token
  });

  clientCache.set(cacheKey, client);
  return client;
}

/**
 * Executes a parameterized SQL query on the specified database target.
 * 
 * @param {object} env - Cloudflare Worker environment bindings
 * @param {string} sql - SQL query string with ? placeholders
 * @param {Array} params - Bound parameter values
 * @param {string} target - 'active' | 'archive_2025' | 'archive_2026'
 * @returns {Promise<Array<object>|object>} Query results
 */
export async function dbQuery(env, sql, params = [], target = "active") {
  const isSelect = /^\s*(SELECT|WITH|PRAGMA|EXPLAIN)\b/i.test(sql);

  // 1. Support isolated test execution with mock database (D1 or SQLite DatabaseSync mock)
  if (env && env.DB) {
    try {
      const stmt = params.length > 0 ? env.DB.prepare(sql).bind(...params) : env.DB.prepare(sql);
      if (isSelect) {
        const { results } = await stmt.all();
        return results || [];
      } else {
        const info = await stmt.run();
        return info;
      }
    } catch (testErr) {
      const errMsg = String(testErr.message || testErr).toLowerCase();
      if (errMsg.includes("quota") || errMsg.includes("limit") || errMsg.includes("blocked")) {
        const err = new Error("Database query quota exceeded: " + testErr.message);
        err.code = "QUOTA_EXCEEDED";
        throw err;
      }
      throw testErr;
    }
  }

  // 2. Resolve Turso Client
  const client = getClient(env, target);

  // If an archive database is not yet configured, return empty dataset gracefully
  if (!client) {
    if (target === "archive_2025" || target === "archive_2026") {
      return isSelect ? [] : { success: true, meta: { changes: 0, last_row_id: null } };
    }
    throw new Error(`Database configuration missing for target "${target}". Please check environment variables.`);
  }

  try {
    const result = await client.execute({ sql, args: params });

    if (isSelect) {
      const cols = result.columns || [];
      const rows = [];
      for (const row of result.rows) {
        const obj = {};
        for (let i = 0; i < cols.length; i++) {
          const colName = cols[i];
          obj[colName] = row[colName] !== undefined ? row[colName] : (row[i] !== undefined ? row[i] : null);
        }
        rows.push(obj);
      }
      return rows;
    } else {
      return {
        success: true,
        meta: {
          changes: result.rowsAffected || 0,
          last_row_id: result.lastInsertRowid ? Number(result.lastInsertRowid) : null
        }
      };
    }
  } catch (err) {
    const msg = String(err.message || err);
    const lower = msg.toLowerCase();

    // Map Turso / SQLite errors to structured codes
    if (lower.includes("quota") || lower.includes("blocked") || lower.includes("limit") || lower.includes("rate limit")) {
      const quotaErr = new Error("Database query quota or limit reached: " + msg);
      quotaErr.code = "QUOTA_EXCEEDED";
      throw quotaErr;
    }

    // Gracefully handle query on non-existent archive table in fresh databases
    if (isSelect && (target === "archive_2025" || target === "archive_2026") && lower.includes("no such table")) {
      return [];
    }

    console.error(`[Turso Query Error] [${target}]:`, msg, "SQL:", sql);
    throw err;
  }
}

/**
 * Executes a batch of SQL queries in a transaction on the specified target.
 */
export async function dbBatch(env, statements, target = "active") {
  // Test mock support
  if (env && env.DB) {
    const results = [];
    for (const stmt of statements) {
      const s = typeof stmt === "string" ? { sql: stmt, params: [] } : stmt;
      const res = await dbQuery(env, s.sql, s.args || s.params || [], target);
      results.push(res);
    }
    return results;
  }

  const client = getClient(env, target);
  if (!client) {
    if (target === "archive_2025" || target === "archive_2026") return [];
    throw new Error(`Database configuration missing for target "${target}".`);
  }

  const formatted = statements.map(s => {
    if (typeof s === "string") return s;
    return { sql: s.sql, args: s.args || s.params || [] };
  });

  return await client.batch(formatted, "write");
}

/**
 * Checks connectivity and returns health status for all four databases:
 * shared (meti-tasks), active (new-database), archive_2025, archive_2026.
 */
export async function checkDatabasesHealth(env) {
  const status = {
    shared: { configured: false, healthy: false, error: null },
    active: { configured: false, healthy: false, error: null },
    archive_2025: { configured: false, healthy: false, error: null },
    archive_2026: { configured: false, healthy: false, error: null }
  };

  const targets = ["shared", "active", "archive_2025", "archive_2026"];

  for (const t of targets) {
    const creds = getDatabaseCredentials(env, t);
    if (!creds) {
      status[t].configured = false;
      continue;
    }
    status[t].configured = true;

    try {
      const client = getClient(env, t);
      if (client) {
        await client.execute("SELECT 1 AS ping");
        status[t].healthy = true;
      }
    } catch (e) {
      status[t].healthy = false;
      status[t].error = e.message;
    }
  }

  return status;
}
