import assert from "node:assert/strict";
import test from "node:test";
import type { TestContext } from "node:test";
import { mkdir, rmdir, stat } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";

const PROJECT_ID = "demo-mathpulse";
const FIRESTORE_HOST = process.env.FIRESTORE_EMULATOR_HOST;
const DOCUMENTS_URL = `http://${FIRESTORE_HOST}/v1/projects/${PROJECT_ID}/databases/(default)/documents`;
const LOCK_PATH = join(tmpdir(), "mathpulse-demo-emulator-tests.lock");
const EMULATOR_LOCK_TIMEOUT_MS = 30_000;

async function acquireEmulatorLock(timeoutMs = EMULATOR_LOCK_TIMEOUT_MS): Promise<() => Promise<void>> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      await mkdir(LOCK_PATH);
      return async () => rmdir(LOCK_PATH);
    } catch (error) {
      if (error instanceof Error && error.message.includes("EEXIST")) {
        await new Promise((resolve) => setTimeout(resolve, 50));
        continue;
      }
      throw error;
    }
  }
  throw new Error(`Timed out acquiring shared Firebase emulator lock after ${timeoutMs}ms`);
}

function authToken(uid: string, role?: string): string {
  const encode = (payload: string): string => Buffer.from(payload).toString("base64url");
  return `${encode("{\"alg\":\"none\",\"typ\":\"JWT\"}")}.${encode(JSON.stringify({
    aud: PROJECT_ID,
    iss: `https://securetoken.google.com/${PROJECT_ID}`,
    sub: uid,
    user_id: uid,
    iat: 1,
    exp: 4_102_444_800,
    firebase: { sign_in_provider: "custom" },
    role,
  }))}.`;
}

interface FirestoreStringFields {
  userId?: string;
  progress?: string;
  displayName?: string;
  role?: string;
  xp?: string;
  type?: string;
  status?: string;
}

function stringFields(values: FirestoreStringFields) {
  return { fields: Object.fromEntries(Object.entries(values).map(([key, value]) => [key, { stringValue: value }])) };
}

async function firestoreRequest(path: string, uid?: string, role?: string, init?: RequestInit): Promise<Response> {
  const headers = new Headers(init?.headers);
  headers.set("content-type", "application/json");
  if (uid) headers.set("authorization", `Bearer ${authToken(uid, role)}`);
  return fetch(`${DOCUMENTS_URL}${path}`, { ...init, headers });
}

async function resetFirestore(): Promise<void> {
  const response = await fetch(`http://${FIRESTORE_HOST}/emulator/v1/projects/${PROJECT_ID}/databases/(default)/documents`, { method: "DELETE" });
  assert.equal(response.status, 200, `Firestore emulator reset failed: ${response.status}`);
}

async function runIsolated(t: TestContext, operation: () => Promise<void>): Promise<void> {
  if ((process.env.GCLOUD_PROJECT || process.env.GOOGLE_CLOUD_PROJECT) !== PROJECT_ID) {
    t.skip("Firestore rules tests require demo-mathpulse project identity");
    return;
  }
  assert.ok(FIRESTORE_HOST, "Firestore emulator is required; tests must not be skipped");
  const releaseLock = await acquireEmulatorLock();
  try {
    const health = await fetch(`http://${FIRESTORE_HOST}/`);
    assert.ok(health.status < 500, `Firestore emulator health check failed: ${health.status}`);
    await resetFirestore();
    await operation();
  } finally {
    try {
      await resetFirestore();
    } finally {
      await releaseLock();
    }
  }
}

test("Firestore emulator lock acquisition fails promptly when another holder owns it", async () => {
  await mkdir(LOCK_PATH);
  let createdLock = true;
  const startedAt = Date.now();
  try {
    await assert.rejects(
      acquireEmulatorLock(100),
      new RegExp("Timed out acquiring shared Firebase emulator lock after 100ms"),
    );
    assert.ok(Date.now() - startedAt < 2_000, "lock acquisition should fail promptly");
    assert.ok((await stat(LOCK_PATH)).isDirectory(), "the existing holder's lock must remain present");
  } finally {
    if (createdLock) {
      await rmdir(LOCK_PATH);
      createdLock = false;
    }
  }
});

test("Firestore rules enforce document ownership", async (t) => runIsolated(t, async () => {
  const write = await firestoreRequest("/progress/owned-progress", "owner", undefined, {
    method: "PATCH",
    body: JSON.stringify(stringFields({ userId: "owner", progress: "started" })),
  });
  assert.equal(write.status, 200);
  const ownerRead = await firestoreRequest("/progress/owned-progress", "owner");
  assert.equal(ownerRead.status, 200);
  const otherRead = await firestoreRequest("/progress/owned-progress", "other");
  assert.equal(otherRead.status, 403);
  const wrongOwnerWrite = await firestoreRequest("/progress/stolen-progress", "other", undefined, {
    method: "PATCH",
    body: JSON.stringify(stringFields({ userId: "owner", progress: "started" })),
  });
  assert.equal(wrongOwnerWrite.status, 403);
}));

test("Firestore rules deny user role privilege escalation", async (t) => runIsolated(t, async () => {
  const create = await firestoreRequest("/users/student-user", "student-user", undefined, {
    method: "PATCH",
    body: JSON.stringify(stringFields({ displayName: "Student" })),
  });
  assert.equal(create.status, 200);
  const escalation = await firestoreRequest("/users/student-user", "student-user", undefined, {
    method: "PATCH",
    body: JSON.stringify(stringFields({ displayName: "Student", role: "admin" })),
  });
  assert.equal(escalation.status, 403);
}));

test("Firestore rules keep server-only records unwritable by clients", async (t) => runIsolated(t, async () => {
  const write = await firestoreRequest("/studentProgress/student-user/stats/summary", "student-user", undefined, {
    method: "PATCH",
    body: JSON.stringify(stringFields({ xp: "100" })),
  });
  assert.equal(write.status, 403);
  const privateDelivery = await firestoreRequest("/_pushDeliveries/delivery-1", "student-user", undefined, {
    method: "PATCH",
    body: JSON.stringify(stringFields({ status: "delivered" })),
  });
  assert.equal(privateDelivery.status, 403);
}));

test("Firestore notification rules scope recipients and block privileged types", async (t) => runIsolated(t, async () => {
  const studentInbox = await firestoreRequest("/notifications/student-a/items/self-item", "student-a", undefined, {
    method: "PATCH",
    body: JSON.stringify(stringFields({ userId: "student-a", type: "system" })),
  });
  assert.equal(studentInbox.status, 200);
  const crossRecipient = await firestoreRequest("/notifications/student-b/items/cross-item", "student-a", undefined, {
    method: "PATCH",
    body: JSON.stringify(stringFields({ userId: "student-b", type: "system" })),
  });
  assert.equal(crossRecipient.status, 403);

  const teacher = await firestoreRequest("/users/teacher-user", "teacher-user", undefined, {
    method: "PATCH",
    body: JSON.stringify(stringFields({ role: "teacher" })),
  });
  assert.equal(teacher.status, 200);
  const teacherNotification = await firestoreRequest("/notifications/student-b/items/assignment", "teacher-user", "teacher", {
    method: "PATCH",
    body: JSON.stringify(stringFields({ userId: "student-b", type: "assignment" })),
  });
  assert.equal(teacherNotification.status, 200);
  const privilegedNotification = await firestoreRequest("/notifications/student-b/items/risk", "teacher-user", "teacher", {
    method: "PATCH",
    body: JSON.stringify(stringFields({ userId: "student-b", type: "risk_alert" })),
  });
  assert.equal(privilegedNotification.status, 403);
}));

async function seed(path: string, fields: Record<string, string>): Promise<void> {
  const response = await fetch(`${DOCUMENTS_URL}${path}`, {
    method: "PATCH",
    headers: { "content-type": "application/json", authorization: "Bearer owner" },
    body: JSON.stringify({
      fields: Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, { stringValue: value }])),
    }),
  });
  assert.equal(response.status, 200, `seeding ${path} failed: ${response.status}`);
}

async function write(path: string, uid: string, fields: Record<string, string>): Promise<number> {
  const mask = Object.keys(fields).map((key) => `updateMask.fieldPaths=${key}`).join("&");
  const response = await firestoreRequest(`${path}?${mask}`, uid, undefined, {
    method: "PATCH",
    body: JSON.stringify({
      fields: Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, { stringValue: value }])),
    }),
  });
  return response.status;
}

async function readStatus(path: string, uid: string): Promise<number> {
  return (await firestoreRequest(path, uid)).status;
}

async function removeStatus(path: string, uid: string): Promise<number> {
  return (await firestoreRequest(path, uid, undefined, { method: "DELETE" })).status;
}

async function listStatus(collectionId: string, field: string, value: string, uid: string): Promise<number> {
  const response = await firestoreRequest(":runQuery", uid, undefined, {
    method: "POST",
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId }],
        where: { fieldFilter: { field: { fieldPath: field }, op: "EQUAL", value: { stringValue: value } } },
      },
    }),
  });
  return response.status;
}

async function seedPeople(): Promise<void> {
  await Promise.all([
    seed("/users/teacher-user", { role: "teacher" }),
    seed("/users/admin-user", { role: "admin" }),
    seed("/users/ana", { role: "student", teacherAckRequired: "yes" }),
    seed("/users/ben", { role: "student" }),
    seed("/users/cai", { role: "student" }),
  ]);
}

test("Only teachers can lift an at-risk pause and work the checklist", async (t) => runIsolated(t, async () => {
  await seedPeople();
  await seed("/interventionChecklists/ana", { studentId: "ana", acknowledged: "no" });
  assert.equal(await write("/users/ana", "ana", { teacherAcknowledged: "yes" }), 403);
  assert.equal(await write("/users/ana", "ana", { displayName: "Ana" }), 200);
  assert.equal(await write("/users/ana", "teacher-user", { teacherAcknowledged: "yes" }), 200);
  assert.equal(await readStatus("/interventionChecklists/ana", "ana"), 403);
  assert.equal(await readStatus("/interventionChecklists/ana", "teacher-user"), 200);
  assert.equal(await write("/interventionChecklists/ana", "ana", { acknowledged: "yes" }), 403);
  assert.equal(await write("/interventionChecklists/ana", "teacher-user", { acknowledged: "yes" }), 200);
  assert.equal(await write("/interventionChecklists/ana", "teacher-user", { studentId: "ben" }), 403);
}));

test("Teacher quiz settings and admin system config are open to their owners only", async (t) => runIsolated(t, async () => {
  await seedPeople();
  assert.equal(await readStatus("/teachers/teacher-user/settings/quizSettings", "teacher-user"), 404);
  assert.equal(await write("/teachers/teacher-user/settings/quizSettings", "teacher-user", { topic: "excluded" }), 200);
  assert.equal(await readStatus("/teachers/teacher-user/settings/quizSettings", "ana"), 403);
  assert.equal(await write("/teachers/ana/settings/quizSettings", "ana", { topic: "excluded" }), 403);
  assert.equal(await write("/system/config", "admin-user", { profile: "default" }), 200);
  assert.equal(await readStatus("/system/config", "teacher-user"), 403);
}));

test("A teacher's risk override is their own and never a student's", async (t) => runIsolated(t, async () => {
  await seedPeople();
  const path = "/riskOverrides/teacher-user_ana";
  assert.equal(await write(path, "teacher-user", { teacherId: "teacher-user", studentId: "ana", level: "low" }), 200);
  assert.equal(await write(path, "teacher-user", { level: "unknown" }), 403);
  assert.equal(await readStatus(path, "ana"), 403);
  assert.equal(await write("/riskOverrides/ana_ana", "ana", { teacherId: "ana", studentId: "ana", level: "low" }), 403);
  assert.equal(await listStatus("riskOverrides", "teacherId", "teacher-user", "teacher-user"), 200);
  assert.equal(await removeStatus(path, "teacher-user"), 200);
}));

test("Friend requests need the receiver's consent", async (t) => runIsolated(t, async () => {
  await seedPeople();
  const request = { senderId: "ana", receiverId: "ben", status: "pending" };
  assert.equal(await write("/friendRequests/ana_ben", "ana", { ...request, status: "accepted" }), 403);
  assert.equal(await write("/friendRequests/ben_ana", "ana", { senderId: "ben", receiverId: "ana", status: "pending" }), 403);
  assert.equal(await write("/friendRequests/ana_ana", "ana", { senderId: "ana", receiverId: "ana", status: "pending" }), 403);
  assert.equal(await write("/friendRequests/ana_ben", "ana", request), 200);
  assert.equal(await write("/friendRequests/ana_ben", "ana", { status: "accepted" }), 403);
  assert.equal(await readStatus("/friendRequests/ana_ben", "cai"), 403);
  assert.equal(await write("/friendRequests/ana_ben", "ben", { senderId: "cai", status: "accepted" }), 403);
  assert.equal(await write("/friendRequests/ana_ben", "ben", { status: "accepted" }), 200);
  assert.equal(await listStatus("friendRequests", "receiverId", "ben", "ben"), 200);
  assert.equal(await listStatus("friendRequests", "receiverId", "ben", "cai"), 403);
  assert.equal(await removeStatus("/friendRequests/ana_ben", "cai"), 403);
  assert.equal(await removeStatus("/friendRequests/ana_ben", "ana"), 200);
}));

test("Tasks are visible to their student and assignable by teachers", async (t) => runIsolated(t, async () => {
  await seedPeople();
  assert.equal(await write("/tasks/homework", "teacher-user", { userId: "ana", assignedBy: "teacher-user", status: "todo" }), 200);
  assert.equal(await write("/tasks/homework", "ana", { status: "in_progress" }), 200);
  assert.equal(await write("/tasks/homework", "ben", { status: "completed" }), 403);
  assert.equal(await removeStatus("/tasks/homework", "ana"), 403);
  assert.equal(await write("/tasks/forged", "ana", { userId: "ana", assignedBy: "teacher-user", status: "todo" }), 403);
  assert.equal(await write("/tasks/own", "ana", { userId: "ana", status: "todo" }), 200);
  assert.equal(await removeStatus("/tasks/own", "ana"), 200);
  assert.equal(await listStatus("tasks", "userId", "ana", "ana"), 200);
}));

test("Students can list the modules assigned to them and to their class", async (t) => runIsolated(t, async () => {
  await seedPeople();
  await seed("/modules/mine", { assignedTo: "ana", moduleType: "teacher_uploaded" });
  await seed("/modules/class", { classSectionId: "g11-a", moduleType: "teacher_uploaded" });
  assert.equal(await listStatus("modules", "assignedTo", "ana", "ana"), 200);
  assert.equal(await listStatus("modules", "assignedTo", "ana", "ben"), 403);
  assert.equal(await listStatus("modules", "classSectionId", "g11-a", "ana"), 200);
  await seed("/modules/curriculum", { title: "Functions" });
  assert.equal(await readStatus("/modules/curriculum", "ana"), 200);
  assert.equal(await readStatus("/modules/mine", "ben"), 403);
}));

test("A student can look up and create their own missing progress and achievement records", async (t) => runIsolated(t, async () => {
  await seedPeople();
  for (const path of ["/progress/ana", "/achievements/ana"]) {
    assert.equal(await readStatus(path, "ana"), 404);
    assert.equal(await readStatus(path, "ben"), 403);
    assert.equal(await write(path, "ana", { userId: "ana" }), 200);
  }
}));
