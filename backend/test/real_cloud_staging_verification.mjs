/**
 * METI Task Tracker — Real Cloud Staging Integration Verification
 * 
 * Executes end-to-end against:
 * 1. Cloudflare Workers Staging: https://meeg-secure-api-staging.islamyasser424.workers.dev
 * 2. Turso Cloud Active DB: https://new-database-islamyasser424-design.aws-eu-west-1.turso.io
 * 3. Turso Cloud Archive 2025: https://archive-2025-islamyasser424-design.aws-eu-west-1.turso.io
 * 4. Turso Cloud Archive 2026: https://archive-2026-islamyasser424-design.aws-eu-west-1.turso.io
 */

import assert from "node:assert/strict";

const BASE_URL = "https://meeg-secure-api-staging.islamyasser424.workers.dev";
let adminToken = "";
let supervisorToken = "";
let labelerToken = "";

async function fetchJson(endpoint, options = {}) {
  const url = `${BASE_URL}${endpoint}`;
  const res = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data, headers: res.headers };
}

async function runTest(name, fn) {
  try {
    process.stdout.write(`  Testing: ${name}... `);
    await fn();
    console.log("\x1b[32m✔ PASS\x1b[0m");
  } catch (err) {
    console.log("\x1b[31m✖ FAIL\x1b[0m");
    console.error(`    Error: ${err.message}`);
    throw err;
  }
}

async function main() {
  console.log("============================================================");
  console.log("REAL CLOUD INTEGRATION VERIFICATION");
  console.log("Worker:", BASE_URL);
  console.log("============================================================\n");

  // 1. Health check & Provider verification
  await runTest("1.1 Health Check reports Turso as cloud database provider", async () => {
    const { status, data } = await fetchJson("/api/health");
    assert.equal(status, 200);
    assert.equal(data.ok, true);
    assert.equal(data.database_provider, "turso");
  });

  // 2. Admin Login
  await runTest("2.1 Admin login on real Turso Cloud database", async () => {
    const { status, data } = await fetchJson("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ username: "admin", password: "StagingAdminPass2026!" })
    });
    assert.equal(status, 200);
    assert.equal(data.ok, true);
    assert.equal(data.user.role, "super admin");
    assert.ok(data.token, "Expected valid session token");
    adminToken = data.token;
  });

  // 3. User verification & Session
  await runTest("3.1 /api/me validates authenticated session", async () => {
    const { status, data } = await fetchJson("/api/me", {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(status, 200);
    assert.equal(data.ok, true);
    assert.equal(data.user.username, "admin");
  });

  // 4. Role provisioning (Supervisor & Labeler)
  await runTest("4.1 Super Admin creates Supervisor and Labeler accounts", async () => {
    const supUsername = `sup_${Date.now()}`;
    const labUsername = `lab_${Date.now()}`;

    const supRes = await fetchJson("/api/users", {
      method: "POST",
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        username: supUsername,
        email: `${supUsername}@meti.internal`,
        full_name: "Staging Supervisor",
        role: "shift sv",
        allowed_pages: "*"
      })
    });
    assert.equal(supRes.status, 201);
    const supPin = supRes.data.recovery_pin;
    assert.ok(supPin, "Expected recovery PIN for new supervisor");

    const labRes = await fetchJson("/api/users", {
      method: "POST",
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        username: labUsername,
        email: `${labUsername}@meti.internal`,
        full_name: "Staging Labeler",
        role: "labeler",
        allowed_pages: "1,2"
      })
    });
    assert.equal(labRes.status, 201);
    const labPin = labRes.data.recovery_pin;
    assert.ok(labPin, "Expected recovery PIN for new labeler");

    // Activate supervisor
    const supAct = await fetchJson("/api/auth/activate", {
      method: "POST",
      body: JSON.stringify({ username: supUsername, recoveryPin: supPin, password: "SupervisorSecurePass123!" })
    });
    assert.equal(supAct.status, 200);

    // Activate labeler
    const labAct = await fetchJson("/api/auth/activate", {
      method: "POST",
      body: JSON.stringify({ username: labUsername, recoveryPin: labPin, password: "LabelerSecurePass123!" })
    });
    assert.equal(labAct.status, 200);

    // Login as supervisor
    const supLogin = await fetchJson("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ username: supUsername, password: "SupervisorSecurePass123!" })
    });
    assert.equal(supLogin.status, 200);
    supervisorToken = supLogin.data.token;

    // Login as labeler
    const labLogin = await fetchJson("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ username: labUsername, password: "LabelerSecurePass123!" })
    });
    assert.equal(labLogin.status, 200);
    labelerToken = labLogin.data.token;
  });

  // 5. Task Submission & Validation
  const testTaskId = `TEST-CLOUD-${Date.now()}`;
  await runTest("5.1 Employee Task Submission persists to active Turso database", async () => {
    const { status, data } = await fetchJson("/api/tasks", {
      method: "POST",
      body: JSON.stringify({
        shift: "Morning",
        unit: "Floor 2",
        labeler_name: "Ahmed Hassan",
        national_id: "29801011234567",
        yubikey_email: "ahmed.hassan@company.corp",
        pc_no: "PC-204",
        modality: "3D Lidar Point Cloud",
        queue_name: "Perception_Core_Q1",
        task_link: `https://labeling.robot.car/#/task/${testTaskId}`,
        task_id: testTaskId,
        object_count: 42,
        pass: "FP",
        stage: "Stage 1",
        qtc_name: "Mohamed Ali"
      })
    });

    assert.equal(status, 201);
    assert.equal(data.ok, true);
    assert.equal(data.task.task_id, testTaskId);
    assert.equal(data.task.source, "Live");
    assert.equal(data.task.object_count, 42);
  });

  // 6. Duplicate Task Prevention
  await runTest("6.1 Duplicate task with same ID and Pass is rejected (409)", async () => {
    const { status, data } = await fetchJson("/api/tasks", {
      method: "POST",
      body: JSON.stringify({
        shift: "Morning",
        unit: "Floor 2",
        labeler_name: "Ahmed Hassan",
        task_id: testTaskId,
        pass: "FP"
      })
    });
    assert.equal(status, 409);
    assert.equal(data.error, "duplicate_task");
  });

  // 7. Security: Mutation Lockdown
  await runTest("7.1 PUT and DELETE /api/tasks/:id are permanently locked (403)", async () => {
    const putRes = await fetchJson("/api/tasks/1", {
      method: "PUT",
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ shift: "Night" })
    });
    assert.equal(putRes.status, 403);

    const delRes = await fetchJson("/api/tasks/1", {
      method: "DELETE",
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(delRes.status, 403);
  });

  // 8. PII Masking: Supervisor vs Labeler
  await runTest("8.1 PII Masking: Supervisor sees full PII, Labeler sees masked PII", async () => {
    const supTasks = await fetchJson(`/api/tasks?search=${testTaskId}`, {
      headers: { Authorization: `Bearer ${supervisorToken}` }
    });
    assert.equal(supTasks.status, 200);
    const supRow = supTasks.data.tasks[0];
    assert.equal(supRow.national_id, "29801011234567");
    assert.equal(supRow.yubikey_email, "ahmed.hassan@company.corp");

    const labTasks = await fetchJson(`/api/tasks?search=${testTaskId}`, {
      headers: { Authorization: `Bearer ${labelerToken}` }
    });
    assert.equal(labTasks.status, 200);
    const labRow = labTasks.data.tasks[0];
    assert.ok(labRow.national_id.includes("******"));
    assert.ok(labRow.yubikey_email.includes("***"));
  });

  // 9. Analytics & KPI Overview
  await runTest("9.1 /api/analytics/overview computes live KPI aggregates from Turso", async () => {
    const { status, data } = await fetchJson("/api/analytics/overview", {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(status, 200);
    assert.equal(data.ok, true);
    assert.ok(data.overview.total_tasks >= 1);
    assert.ok(data.overview.total_labelers >= 1);
  });

  // 10. Archive 2025 (15 business fields, 0 rows)
  await runTest("10.1 /api/archive/2025 connects to archive-2025 database cleanly", async () => {
    const { status, data } = await fetchJson("/api/archive/2025", {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(status, 200);
    assert.equal(data.ok, true);
    assert.equal(data.total, 0);
    assert.equal(data.rows.length, 0);
    assert.equal(data.archive, "2025");
  });

  // 11. Archive 2026 (17 business fields, 0 rows)
  await runTest("11.1 /api/archive/2026 connects to archive-2026 database cleanly", async () => {
    const { status, data } = await fetchJson("/api/archive/2026", {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(status, 200);
    assert.equal(data.ok, true);
    assert.equal(data.total, 0);
    assert.equal(data.rows.length, 0);
    assert.equal(data.archive, "2026");
  });

  // 12. Keyset pagination and delta sync
  await runTest("12.1 /api/tasks/delta provides incremental delta stream", async () => {
    const { status, data } = await fetchJson("/api/tasks/delta?limit=50", {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(status, 200);
    assert.equal(data.ok, true);
    assert.ok(Array.isArray(data.changes));
    assert.ok(data.changes.length >= 1);
    assert.ok(data.cursor !== undefined);
  });

  console.log("\n============================================================");
  console.log("ALL REAL CLOUD INTEGRATION TESTS PASSED WITH 100% SUCCESS!");
  console.log("============================================================");
}

main().catch(err => {
  console.error("\nFATAL ERROR in real_cloud_staging_verification:", err);
  process.exit(1);
});
