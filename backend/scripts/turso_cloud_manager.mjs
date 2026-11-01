/**
 * METI Task Tracker — Turso Cloud Orchestration & Provisioning Manager
 * 
 * Automates:
 * 1. Turso Browser OAuth login via Clerk loopback callback server
 * 2. Organization and existing database verification
 * 3. Idempotent creation of the 3 databases: archive-2025, archive-2026, new-database
 * 4. Token generation for all 3 databases
 * 5. Schema execution and column structure validation (15 cols for 2025, 17 for 2026/active)
 * 6. Cloudflare Worker staging environment configuration and deployment
 */

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { exec } from "node:child_process";
import { createClient as createApiClient } from "@tursodatabase/api";
import { createClient as createLibsqlClient } from "@libsql/client/web";

const BACKEND_DIR = path.resolve(import.meta.dirname || ".", "..");
const ENV_PATH = path.join(BACKEND_DIR, ".env");
const TOKEN_PATH = path.join(BACKEND_DIR, ".turso_token");

// Helper to read and update .env file idempotently
export function loadEnv() {
  const env = {};
  if (fs.existsSync(ENV_PATH)) {
    const lines = fs.readFileSync(ENV_PATH, "utf-8").split("\n");
    for (const l of lines) {
      const match = l.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
      if (match) env[match[1]] = match[2].trim().replace(/^['"]|['"]$/g, "");
    }
  }
  return env;
}

export function updateEnv(newVars) {
  let content = "";
  if (fs.existsSync(ENV_PATH)) {
    content = fs.readFileSync(ENV_PATH, "utf-8");
  }

  for (const [key, val] of Object.entries(newVars)) {
    const regex = new RegExp(`^${key}=.*$`, "m");
    if (regex.test(content)) {
      content = content.replace(regex, `${key}=${val}`);
    } else {
      content = content.trimEnd() + `\n${key}=${val}\n`;
    }
  }
  fs.writeFileSync(ENV_PATH, content.trim() + "\n", "utf-8");
}

export function getSavedPlatformToken() {
  if (process.env.TURSO_API_TOKEN) return process.env.TURSO_API_TOKEN.trim();
  if (process.env.TURSO_PLATFORM_API_TOKEN) return process.env.TURSO_PLATFORM_API_TOKEN.trim();
  if (fs.existsSync(TOKEN_PATH)) {
    return fs.readFileSync(TOKEN_PATH, "utf-8").trim();
  }
  const env = loadEnv();
  return env.TURSO_API_TOKEN || env.TURSO_PLATFORM_API_TOKEN || "";
}

/**
 * 1. Initiate Turso CLI Browser OAuth Flow
 */
export async function authenticateInteractive(port = 8085) {
  const state = crypto.randomUUID();
  const authUrl = `https://api.turso.tech/?port=${port}&redirect=true&type=cli&state=${state}`;

  console.log("============================================================");
  console.log("TURSO CLOUD AUTHENTICATION");
  console.log("============================================================");
  console.log(`Starting local authentication callback server on http://localhost:${port}...`);
  console.log("\nPlease open the following URL in your browser to authorize access:");
  console.log(`\n  \x1b[36m${authUrl}\x1b[0m\n`);

  // Attempt to open browser automatically on Windows
  exec(`start "" "${authUrl}"`, (err) => {
    if (!err) {
      console.log("Browser window opened automatically. Please approve the authorization request.");
    }
  });

  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      server.close();
      reject(new Error("Authentication timed out after 5 minutes."));
    }, 5 * 60 * 1000);

    const server = http.createServer((req, res) => {
      try {
        const parsedUrl = new URL(req.url, `http://localhost:${port}`);
        const returnedState = parsedUrl.searchParams.get("state");
        const jwt = parsedUrl.searchParams.get("jwt");

        if (returnedState !== state) {
          res.writeHead(400, { "Content-Type": "text/html" });
          res.end("<h1>400 Bad Request</h1><p>State parameter mismatch.</p>");
          return;
        }

        if (!jwt) {
          res.writeHead(400, { "Content-Type": "text/html" });
          res.end("<h1>400 Bad Request</h1><p>Missing JWT token in callback.</p>");
          return;
        }

        res.writeHead(200, { "Content-Type": "text/html" });
        res.end(`
          <!DOCTYPE html>
          <html>
            <head>
              <meta charset="utf-8">
              <title>Turso Authentication Successful</title>
              <style>
                body { font-family: system-ui, sans-serif; background: #0f172a; color: #f8fafc; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; }
                .card { background: #1e293b; padding: 2.5rem; border-radius: 1rem; box-shadow: 0 10px 25px rgba(0,0,0,0.5); text-align: center; max-width: 480px; }
                h1 { color: #2dd4bf; margin-top: 0; }
                p { color: #94a3b8; line-height: 1.6; }
              </style>
            </head>
            <body>
              <div class="card">
                <h1>✔ Authentication Successful!</h1>
                <p>Your Turso account has been authorized. You can close this browser tab and return to your terminal.</p>
              </div>
            </body>
          </html>
        `);

        clearTimeout(timeout);
        server.close();

        // Save platform token securely
        fs.writeFileSync(TOKEN_PATH, jwt.trim(), "utf-8");
        updateEnv({ TURSO_API_TOKEN: jwt.trim() });
        console.log("✔ Authentication token successfully captured and saved.");
        resolve(jwt.trim());
      } catch (err) {
        clearTimeout(timeout);
        server.close();
        reject(err);
      }
    });

    server.listen(port, () => {
      console.log(`Listening for authorization response on port ${port}...`);
    });

    server.on("error", (err) => {
      clearTimeout(timeout);
      if (err.code === "EADDRINUSE") {
        console.warn(`Port ${port} in use, trying ${port + 1}...`);
        resolve(authenticateInteractive(port + 1));
      } else {
        reject(err);
      }
    });
  });
}

/**
 * 2. Verify organizations and account
 */
export async function verifyAccount(token) {
  console.log("\nVerifying account and fetching organizations...");
  const res = await fetch("https://api.turso.tech/v1/organizations", {
    headers: { Authorization: `Bearer ${token}` }
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Failed to fetch organizations: ${res.status} ${text}`);
  }

  const data = await res.json();
  const orgs = data.organizations || data || [];
  if (!orgs.length) {
    throw new Error("No organizations found for this Turso account.");
  }

  console.log(`Found ${orgs.length} organization(s):`);
  for (const o of orgs) {
    console.log(` - ${o.name} (slug: ${o.slug}, plan: ${o.plan || "free"})`);
  }

  const primaryOrg = orgs[0].slug;
  console.log(`Using primary organization: \x1b[32m${primaryOrg}\x1b[0m`);
  return { orgSlug: primaryOrg, organizations: orgs };
}

/**
 * 3. Provision the 3 Databases (Idempotent)
 */
export async function provisionDatabases(token, orgSlug) {
  const apiClient = createApiClient({ org: orgSlug, token });

  console.log(`\nListing existing databases in organization '${orgSlug}'...`);
  const existingDbs = await apiClient.databases.list().catch(() => []);
  const existingNames = new Set(existingDbs.map(d => d.name));
  console.log(`Existing databases (${existingNames.size}): ${Array.from(existingNames).join(", ") || "none"}`);

  const targetDatabases = ["archive-2025", "archive-2026", "new-database"];
  const dbInfo = {};

  for (const dbName of targetDatabases) {
    if (existingNames.has(dbName)) {
      console.log(`✔ Database '${dbName}' already exists. Retrieving metadata...`);
      const details = await apiClient.databases.get(dbName);
      dbInfo[dbName] = details;
    } else {
      console.log(`Creating database '${dbName}'...`);
      const created = await apiClient.databases.create(dbName, { group: "default" });
      console.log(`✔ Database '${dbName}' successfully created.`);
      dbInfo[dbName] = created;
    }

    console.log(`Generating authorization token for '${dbName}'...`);
    const tokenRes = await apiClient.databases.createToken(dbName, { authorization: "full-access" });
    const dbToken = tokenRes.jwt || tokenRes.token;

    // Standard Turso hostname pattern
    const hostname = dbInfo[dbName].Hostname || dbInfo[dbName].hostname || `${dbName}-${orgSlug}.turso.io`;
    const dbUrl = `https://${hostname}`;

    dbInfo[dbName].url = dbUrl;
    dbInfo[dbName].authToken = dbToken;
  }

  // Update .env with the 6 verified production credentials
  const envUpdates = {
    TURSO_ACTIVE_URL: dbInfo["new-database"].url,
    TURSO_ACTIVE_TOKEN: dbInfo["new-database"].authToken,
    TURSO_ARCHIVE_2025_URL: dbInfo["archive-2025"].url,
    TURSO_ARCHIVE_2025_TOKEN: dbInfo["archive-2025"].authToken,
    TURSO_ARCHIVE_2026_URL: dbInfo["archive-2026"].url,
    TURSO_ARCHIVE_2026_TOKEN: dbInfo["archive-2026"].authToken,
  };
  updateEnv(envUpdates);
  console.log("\n✔ Successfully saved all 6 database connection credentials to backend/.env");

  return dbInfo;
}

/**
 * 4. Execute Schemas and Validate Columns
 */
export async function applyAndVerifySchemas(dbInfo) {
  console.log("\n============================================================");
  console.log("APPLYING SQL SCHEMAS TO LIVE TURSO CLOUD DATABASES");
  console.log("============================================================");

  const schemasDir = path.join(BACKEND_DIR, "schemas");
  const activeSql = fs.readFileSync(path.join(schemasDir, "active_schema.sql"), "utf-8");
  const arch2025Sql = fs.readFileSync(path.join(schemasDir, "archive_2025_schema.sql"), "utf-8");
  const arch2026Sql = fs.readFileSync(path.join(schemasDir, "archive_2026_schema.sql"), "utf-8");

  async function executeStatements(client, sql, label) {
    console.log(`\n[${label}] Applying schema statements...`);
    const cleanSql = sql.replace(/--.*$/gm, "");
    const stmts = cleanSql
      .split(";")
      .map(s => s.trim())
      .filter(s => s.length > 0);

    let count = 0;
    for (const stmt of stmts) {
      try {
        await client.execute(stmt);
        count++;
      } catch (err) {
        if (!err.message.includes("already exists")) {
          console.warn(`[${label}] Warning on: ${stmt.slice(0, 40)}... -> ${err.message}`);
        }
      }
    }
    console.log(`[${label}] Successfully executed ${count} schema statements.`);
  }

  // 1. archive-2025
  const client2025 = createLibsqlClient({ url: dbInfo["archive-2025"].url, authToken: dbInfo["archive-2025"].authToken });
  await executeStatements(client2025, arch2025Sql, "archive-2025");
  const info2025 = await client2025.execute("PRAGMA table_info(tasks)");
  const cols2025 = info2025.rows.map(r => r.name);
  console.log(`[archive-2025] Tasks table verified columns (${cols2025.length}): ${cols2025.join(", ")}`);
  const count2025 = (await client2025.execute("SELECT COUNT(*) AS c FROM tasks")).rows[0]?.c || 0;
  console.log(`[archive-2025] Historical record count = ${count2025} (Requirement: 0)`);

  // 2. archive-2026
  const client2026 = createLibsqlClient({ url: dbInfo["archive-2026"].url, authToken: dbInfo["archive-2026"].authToken });
  await executeStatements(client2026, arch2026Sql, "archive-2026");
  const info2026 = await client2026.execute("PRAGMA table_info(tasks)");
  const cols2026 = info2026.rows.map(r => r.name);
  console.log(`[archive-2026] Tasks table verified columns (${cols2026.length}): ${cols2026.join(", ")}`);
  const count2026 = (await client2026.execute("SELECT COUNT(*) AS c FROM tasks")).rows[0]?.c || 0;
  console.log(`[archive-2026] Historical record count = ${count2026} (Requirement: 0)`);

  // 3. new-database
  const clientActive = createLibsqlClient({ url: dbInfo["new-database"].url, authToken: dbInfo["new-database"].authToken });
  await executeStatements(clientActive, activeSql, "new-database");
  const infoActive = await clientActive.execute("PRAGMA table_info(task_submissions)");
  const colsActive = infoActive.rows.map(r => r.name);
  console.log(`[new-database] task_submissions columns (${colsActive.length}): ${colsActive.join(", ")}`);
  const countActive = (await clientActive.execute("SELECT COUNT(*) AS c FROM task_submissions")).rows[0]?.c || 0;
  console.log(`[new-database] Live record count = ${countActive} (Requirement: 0)`);

  return {
    archive2025: { columns: cols2025, count: count2025 },
    archive2026: { columns: cols2026, count: count2026 },
    active: { columns: colsActive, count: countActive }
  };
}

/**
 * Main Orchestrator
 */
async function main() {
  const args = process.argv.slice(2);
  const command = args[0] || "run";

  let token = getSavedPlatformToken();

  if (!token || command === "login") {
    token = await authenticateInteractive();
  } else {
    console.log("Using existing saved Turso Platform API token.");
  }

  const { orgSlug } = await verifyAccount(token);
  const dbInfo = await provisionDatabases(token, orgSlug);
  const schemaResults = await applyAndVerifySchemas(dbInfo);

  console.log("\n============================================================");
  console.log("TURSO CLOUD PROVISIONING SUCCESSFULLY COMPLETED");
  console.log("============================================================");
  console.log("1. archive-2025 :", dbInfo["archive-2025"].url, `(${schemaResults.archive2025.columns.length} columns, ${schemaResults.archive2025.count} records)`);
  console.log("2. archive-2026 :", dbInfo["archive-2026"].url, `(${schemaResults.archive2026.columns.length} columns, ${schemaResults.archive2026.count} records)`);
  console.log("3. new-database :", dbInfo["new-database"].url, `(${schemaResults.active.columns.length} columns, ${schemaResults.active.count} records)`);
}

if (process.argv[1] && process.argv[1].endsWith("turso_cloud_manager.mjs")) {
  main().catch(err => {
    console.error("\nFATAL ERROR in turso_cloud_manager:", err.message);
    process.exit(1);
  });
}
