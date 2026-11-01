/**
 * Push Cloudflare Secrets to Staging Worker Environment
 */

import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

const BACKEND_DIR = path.resolve(import.meta.dirname || ".", "..");
const ENV_PATH = path.join(BACKEND_DIR, ".env");

function loadEnv() {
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

const envVars = loadEnv();

if (!envVars.TURSO_SHARED_URL) {
  envVars.TURSO_SHARED_URL = envVars.TURSO_URL;
}
if (!envVars.TURSO_SHARED_TOKEN) {
  envVars.TURSO_SHARED_TOKEN = envVars.TURSO_TOKEN;
}

const requiredSecrets = [
  "TURSO_SHARED_URL",
  "TURSO_SHARED_TOKEN",
  "TURSO_ACTIVE_URL",
  "TURSO_ACTIVE_TOKEN",
  "TURSO_ARCHIVE_2025_URL",
  "TURSO_ARCHIVE_2025_TOKEN",
  "TURSO_ARCHIVE_2026_URL",
  "TURSO_ARCHIVE_2026_TOKEN",
  "SESSION_SECRET",
  "SETUP_TOKEN"
];

// Ensure fallback session secret if not set
if (!envVars.SESSION_SECRET) {
  envVars.SESSION_SECRET = "staging_super_secret_session_key_meeg_2026";
}
if (!envVars.SETUP_TOKEN) {
  envVars.SETUP_TOKEN = "staging_initial_setup_token_secure_2026";
}

async function putSecret(key, value) {
  return new Promise((resolve, reject) => {
    console.log(`Setting secret '${key}' on staging environment...`);
    const proc = spawn("cmd.exe", ["/c", "npx", "wrangler", "secret", "put", key, "--env", "staging"], {
      cwd: BACKEND_DIR,
      stdio: ["pipe", "pipe", "pipe"]
    });

    let stdout = "";
    let stderr = "";

    proc.stdout.on("data", d => stdout += d.toString());
    proc.stderr.on("data", d => stderr += d.toString());

    proc.stdin.write(value + "\n");
    proc.stdin.end();

    proc.on("close", code => {
      if (code === 0) {
        console.log(`✔ Secret '${key}' successfully configured.`);
        resolve();
      } else {
        console.error(`Failed to put secret '${key}':`, stderr || stdout);
        reject(new Error(`Exit code ${code}`));
      }
    });
  });
}

async function main() {
  console.log("============================================================");
  console.log("Configuring Cloudflare Staging Secrets");
  console.log("Worker: meeg-secure-api-staging");
  console.log("============================================================");

  for (const key of requiredSecrets) {
    const val = envVars[key];
    if (!val) {
      console.warn(`[SKIP] Missing value for ${key} in .env`);
      continue;
    }
    await putSecret(key, val);
  }

  console.log("\n============================================================");
  console.log("All staging secrets successfully configured!");
  console.log("============================================================");
}

main().catch(err => {
  console.error("FATAL ERROR in push_staging_secrets:", err);
  process.exit(1);
});
