/**
 * METI Task Tracker — Real Cloud Staging Integration Verification
 * 
 * Executes end-to-end against all 4 Turso Cloud databases via Cloudflare Workers Staging:
 * 1. Cloudflare Workers Staging: https://meeg-secure-api-staging.islamyasser424.workers.dev
 * 2. Shared DB (meti-tasks): Authoritative users (6), custom queues (27), custom QTC (117)
 * 3. Active DB (new-database): Live tasks submissions, sync checkpoints, delta sync
 * 4. Archive 2025 (archive-2025): 54,539 historical records with 15 business fields
 * 5. Archive 2026 (archive-2026): Empty archive ready for future 2026 historical data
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
  console.log("FOUR-DATABASE REAL CLOUD INTEGRATION VERIFICATION");
  console.log("Worker Staging URL:", BASE_URL);
  console.log("============================================================\n");

  // 1. Health check & 4-Database Connectivity
  await runTest("1.1 Health Check reports Turso and 4 healthy cloud databases", async () => {
    const { status, data } = await fetchJson("/api/health?check_db=1");
    assert.equal(status, 200);
    assert.equal(data.ok, true);
    assert.equal(data.database_provider, "turso");
    assert.ok(data.databases, "Expected databases health block");
    
    // Verify all 4 databases are configured and healthy
    assert.equal(data.databases.shared.healthy, true, "Shared DB (meti-tasks) must be healthy");
    assert.equal(data.databases.active.healthy, true, "Active DB (new-database) must be healthy");
    assert.equal(data.databases.archive_2025.healthy, true, "Archive 2025 DB must be healthy");
    assert.equal(data.databases.archive_2026.healthy, true, "Archive 2026 DB must be healthy");
  });

  // 2. Shared DB (meti-tasks): Verify Custom Queues & QTC
  await runTest("2.1 Shared DB: /api/queues returns 27 custom queues from meti-tasks", async () => {
    const { status, data } = await fetchJson("/api/queues");
    assert.equal(status, 200);
    assert.equal(data.ok, true);
    assert.ok(Array.isArray(data.queues), "Expected queues array");
    assert.equal(data.queues.length, 27, `Expected 27 queues in meti-tasks, got ${data.queues.length}`);
  });

  await runTest("2.2 Shared DB: /api/qtc returns 117 custom QTC records from meti-tasks", async () => {
    const { status, data } = await fetchJson("/api/qtc");
    assert.equal(status, 200);
    assert.equal(data.ok, true);
    assert.ok(Array.isArray(data.qtc), "Expected qtc array");
    assert.equal(data.qtc.length, 117, `Expected 117 QTC records in meti-tasks, got ${data.qtc.length}`);
  });

  // 3. Shared DB (meti-tasks): Authentication with preserved admin user
  await runTest("3.1 Shared DB: Admin login succeeds against meti-tasks dashboard_users", async () => {
    const { status, data } = await fetchJson("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ username: "admin", password: "Meti@123456" })
    });
    assert.equal(status, 200);
    assert.equal(data.ok, true);
    assert.equal(data.user.role, "super admin");
    assert.ok(data.token, "Expected valid session token");
    adminToken = data.token;
  });

  await runTest("3.2 Shared DB: /api/me validates authenticated session token", async () => {
    const { status, data } = await fetchJson("/api/me", {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(status, 200);
    assert.equal(data.ok, true);
    assert.equal(data.user.username, "admin");
  });

  // 4. Shared DB: User Provisioning & Activation
  await runTest("4.1 Shared DB: Super Admin creates Supervisor and Labeler accounts", async () => {
    const supUsername = `sup_stage_${Date.now()}`;
    const labUsername = `lab_stage_${Date.now()}`;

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

  // 5. Active DB (new-database): Task Submission & Operations
  const testTaskId = `TEST-FOUR-DB-${Date.now()}`;
  await runTest("5.1 Active DB: Task Submission routes exclusively to new-database", async () => {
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
        object_count: 55,
        pass: "FP",
        stage: "Stage 1",
        qtc_name: "Mohamed Ali"
      })
    });

    assert.equal(status, 201);
    assert.equal(data.ok, true);
    assert.equal(data.task.task_id, testTaskId);
    assert.equal(data.task.source, "Live");
    assert.equal(data.task.object_count, 55);
  });

  await runTest("5.2 Active DB: Duplicate task rejection enforces idempotency (409)", async () => {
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

  await runTest("5.3 Active DB: Immutable audit trail locks PUT and DELETE (403)", async () => {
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

  // 6. Security: PII Masking Verification
  await runTest("6.1 Security: Supervisor sees unmasked PII, Labeler sees masked PII", async () => {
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

  // 7. Active DB: Analytics & Delta Sync
  await runTest("7.1 Active DB: /api/analytics/overview computes live KPI aggregates", async () => {
    const { status, data } = await fetchJson("/api/analytics/overview", {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(status, 200);
    assert.equal(data.ok, true);
    assert.ok(data.overview.total_tasks >= 1);
  });

  await runTest("7.2 Active DB: /api/tasks/delta provides incremental changes", async () => {
    const { status, data } = await fetchJson("/api/tasks/delta?limit=50", {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(status, 200);
    assert.equal(data.ok, true);
    assert.ok(Array.isArray(data.changes));
    assert.ok(data.changes.length >= 1);
  });

  // 8. Archive 2025 DB (archive-2025): 54,539 Imported Historical Records & 15 Business Fields
  await runTest("8.1 Archive 2025 DB: /api/archive/2025 verifies 54,539 imported records", async () => {
    const { status, data } = await fetchJson("/api/archive/2025?limit=5", {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(status, 200);
    assert.equal(data.ok, true);
    assert.equal(data.archive, "2025");
    assert.equal(data.total, 54539, `Expected 54,539 records in archive-2025, got ${data.total}`);
    assert.equal(data.rows.length, 5);

    // Verify presence of all 15 required business fields on first row
    const row = data.rows[0];
    assert.ok("labelers_data_range" in row, "Missing labelers_data_range");
    assert.ok("shift" in row, "Missing shift");
    assert.ok("unit" in row, "Missing unit");
    assert.ok("qtc_name" in row, "Missing qtc_name");
    assert.ok("yubikey_email_numbers_only" in row, "Missing yubikey_email_numbers_only");
    assert.ok("pc_no_original" in row, "Missing pc_no_original");
    assert.ok("task_tybe" in row, "Missing task_tybe");
    assert.ok("skipped_data_range" in row, "Missing skipped_data_range");
    assert.ok("submissions_data_range" in row, "Missing submissions_data_range");
    assert.ok("modality" in row, "Missing modality");
    assert.ok("fp_qa" in row, "Missing fp_qa");
    assert.ok("queue" in row, "Missing queue");
    assert.ok("number_of_objects" in row, "Missing number_of_objects");
    assert.ok("hc_data_range" in row, "Missing hc_data_range");
    assert.ok("actual_id" in row, "Missing actual_id");
  });

  // 9. Archive 2026 DB (archive-2026): Clean, 0 records
  await runTest("9.1 Archive 2026 DB: /api/archive/2026 connects and reports 0 records", async () => {
    const { status, data } = await fetchJson("/api/archive/2026", {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(status, 200);
    assert.equal(data.ok, true);
    assert.equal(data.archive, "2026");
    assert.equal(data.total, 0, "Archive 2026 must start clean with 0 records");
    assert.equal(data.rows.length, 0);
  });

  console.log("\n============================================================");
  console.log("ALL FOUR-DATABASE REAL CLOUD INTEGRATION TESTS PASSED 100%!");
  console.log("============================================================");
}

main().catch(err => {
  console.error("\nFATAL ERROR in real_cloud_staging_verification:", err);
  process.exit(1);
});
