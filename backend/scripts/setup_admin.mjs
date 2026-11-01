/**
 * Secure Initial Super Admin Setup Tool
 * 
 * Securely provisions the root Super Admin account in the active Turso database
 * using PBKDF2-SHA256 password hashing (100,000 iterations).
 * 
 * Usage:
 *   ADMIN_USERNAME="admin" ADMIN_PASSWORD="YourSecurePassword123!" ADMIN_FULL_NAME="Super Administrator" node backend/scripts/setup_admin.mjs
 */

import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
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

function ask(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise(resolve => {
    rl.question(question, answer => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

function bufferToHex(buf) {
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
}

function bufferToBase64Url(buf) {
  const binary = Array.from(new Uint8Array(buf)).map(b => String.fromCharCode(b)).join("");
  return Buffer.from(binary, "binary").toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

async function hashPassword(plainText) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    enc.encode(plainText),
    { name: "PBKDF2" },
    false,
    ["deriveBits", "deriveKey"]
  );

  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: salt,
      iterations: 100000,
      hash: "SHA-256"
    },
    keyMaterial,
    256
  );

  const saltB64 = bufferToBase64Url(salt);
  const hashB64 = bufferToBase64Url(derivedBits);
  return `pbkdf2-sha256$100000$${saltB64}$${hashB64}`;
}

async function main() {
  console.log("============================================================");
  console.log("METI Task Tracker — Super Admin Provisioning Tool");
  console.log("============================================================");

  const activeUrl = normalizeUrl(getEnv("TURSO_ACTIVE_URL") || getEnv("TURSO_URL"));
  const activeToken = getEnv("TURSO_ACTIVE_TOKEN") || getEnv("TURSO_TOKEN");

  if (!activeUrl || !activeToken) {
    console.error("ERROR: Active Turso database credentials not configured.");
    console.error("Please provide TURSO_ACTIVE_URL and TURSO_ACTIVE_TOKEN in environment or .env");
    process.exit(1);
  }

  let username = getEnv("ADMIN_USERNAME");
  let password = getEnv("ADMIN_PASSWORD");
  let fullName = getEnv("ADMIN_FULL_NAME") || "Super Administrator";
  let email = getEnv("ADMIN_EMAIL") || "admin@meti.internal";

  if (!username) {
    username = await ask("Enter Super Admin username (e.g. admin): ");
  }
  if (!password) {
    password = await ask("Enter Super Admin password (min 8 chars): ");
  }

  if (!username || username.length < 3) {
    console.error("ERROR: Username must be at least 3 characters.");
    process.exit(1);
  }
  if (!password || password.length < 8) {
    console.error("ERROR: Password must be at least 8 characters.");
    process.exit(1);
  }

  console.log("\nHashing credentials with PBKDF2-SHA256 (100,000 iterations)...");
  const passwordHash = await hashPassword(password);

  const client = createClient({ url: activeUrl, authToken: activeToken });

  console.log("Checking if users already exist in active database...");
  const checkRes = await client.execute("SELECT COUNT(*) as count FROM dashboard_users");
  const count = checkRes.rows[0]?.count || 0;

  if (count > 0) {
    console.log(`Database already has ${count} existing user(s).`);
    const answer = await ask("Do you want to insert/update this Super Admin? (y/N): ");
    if (answer.toLowerCase() !== "y") {
      console.log("Setup aborted.");
      process.exit(0);
    }
  }

  console.log(`Creating Super Admin user '${username}'...`);
  await client.execute({
    sql: `INSERT INTO dashboard_users (username, password, full_name, role, status, email, created_at)
          VALUES (?, ?, ?, 'super admin', 'active', ?, datetime('now'))
          ON CONFLICT(username) DO UPDATE SET password = excluded.password, role = 'super admin', status = 'active'`,
    args: [username.toLowerCase().trim(), passwordHash, fullName, email]
  });

  console.log("\n============================================================");
  console.log(`SUCCESS: Super Admin account '${username}' successfully provisioned!`);
  console.log("Role: 'super admin'");
  console.log("Status: 'active'");
  console.log("Algorithm: PBKDF2-SHA256 (100k rounds)");
  console.log("============================================================");
}

main().catch(err => {
  console.error("FATAL setup error:", err);
  process.exit(1);
});
