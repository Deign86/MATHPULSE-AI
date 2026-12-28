import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { defineService } from 'e2e';

const PROJECT = 'demo-mathpulse';
const AUTH = 'http://127.0.0.1:9099';
const FIRESTORE = `http://127.0.0.1:8080/emulator/v1/projects/${PROJECT}/databases/(default)/documents`;
const DOCUMENTS = `http://127.0.0.1:8080/v1/projects/${PROJECT}/databases/(default)/documents`;
// The emulators accept this token as an administrator, which skips the rules for test setup.
const ADMIN = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
const PASSWORD = 'emulator-only';

type Value = string | number | boolean | Date | null | Value[] | { [key: string]: Value };
type Fields = Record<string, Value>;
type Encoded =
  | { nullValue: null }
  | { stringValue: string }
  | { booleanValue: boolean }
  | { integerValue: string }
  | { doubleValue: number }
  | { timestampValue: string }
  | { arrayValue: { values?: Encoded[] } }
  | { mapValue: { fields?: Record<string, Encoded> } };

const encode = (value: Value): Encoded => {
  if (value === null) return { nullValue: null };
  if (value instanceof Date) return { timestampValue: value.toISOString() };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(encode) } };
  if (value === true || value === false) return { booleanValue: value };
  if (Number.isInteger(value)) return { integerValue: String(value) };
  if (Number.isFinite(value)) return { doubleValue: Number(value) };
  if (value instanceof Object) return { mapValue: { fields: encodeFields(value) } };
  return { stringValue: String(value) };
};

const encodeFields = (fields: Fields): Record<string, Encoded> =>
  Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, encode(value)]));

const decode = (value: Encoded): Value => {
  if ('stringValue' in value) return value.stringValue;
  if ('booleanValue' in value) return value.booleanValue;
  if ('integerValue' in value) return Number(value.integerValue);
  if ('doubleValue' in value) return value.doubleValue;
  if ('timestampValue' in value) return new Date(value.timestampValue);
  if ('arrayValue' in value) return (value.arrayValue.values ?? []).map(decode);
  if ('mapValue' in value) return decodeFields(value.mapValue.fields ?? {});
  return null;
};

const decodeFields = (fields: Record<string, Encoded>): Fields =>
  Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, decode(value)]));

const request = async (method: string, url: string, body?: string): Promise<Response> => {
  const response = await fetch(url, { method, headers: ADMIN, body });
  if (!response.ok && response.status !== 404) throw new Error(`${method} ${url}: ${response.status} ${await response.text()}`);
  return response;
};

export const write = async (path: string, fields: Fields): Promise<void> => {
  await request('PATCH', `${DOCUMENTS}/${path}`, JSON.stringify({ fields: encodeFields(fields) }));
};

export const read = async (path: string): Promise<Fields | null> => {
  const response = await request('GET', `${DOCUMENTS}/${path}`);
  if (response.status === 404) return null;
  const stored: { fields?: Record<string, Encoded> } = await response.json();
  return decodeFields(stored.fields ?? {});
};

export const list = async (collection: string): Promise<Fields[]> => {
  const response = await request('GET', `${DOCUMENTS}/${collection}`);
  const page: { documents?: { fields?: Record<string, Encoded> }[] } = await response.json();
  return (page.documents ?? []).map((entry) => decodeFields(entry.fields ?? {}));
};

const STUDENTS = [
  { uid: 'ana', name: 'Ana Reyes', totalXP: 300, average: 48, risk: 'High' },
  { uid: 'ben', name: 'Ben Cruz', totalXP: 500, average: 82, risk: 'Low' },
  { uid: 'cai', name: 'Cai Santos', totalXP: 400, average: 75, risk: 'Low' },
];

const createAccounts = async (): Promise<void> => {
  await request('DELETE', `${AUTH}/emulator/v1/projects/${PROJECT}/accounts`);
  for (const uid of ['teacher', ...STUDENTS.map((student) => student.uid)]) {
    await request('POST', `${AUTH}/identitytoolkit.googleapis.com/v1/projects/${PROJECT}/accounts`, JSON.stringify({
      localId: uid, email: `${uid}@example.test`, password: PASSWORD, emailVerified: true,
    }));
  }
};

/** Empties Firestore and writes one teacher with one class of three students. */
export const reset = async (): Promise<void> => {
  await request('DELETE', FIRESTORE);
  const now = new Date();
  const today = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });
  await write('users/teacher', { uid: 'teacher', name: 'Ms. Cruz', email: 'teacher@example.test', role: 'teacher', department: 'Mathematics', createdAt: now, updatedAt: now });
  await write('classrooms/c1', { name: 'STEM A', teacherId: 'teacher', managerId: 'teacher', grade: 'Grade 11', section: 'STEM A', studentCount: STUDENTS.length, avgScore: 68, classSectionId: 'c1' });
  for (const [index, { uid, name, totalXP, average, risk }] of STUDENTS.entries()) {
    const classFields = { grade: 'Grade 11', section: 'STEM A', classSectionId: 'c1', lrn: `12345678900${index}` };
    await write(`users/${uid}`, { uid, name, email: `${uid}@example.test`, role: 'student', level: 3, currentXP: 50, totalXP, streak: 0, friends: [], atRiskSubjects: [], adviserTeacherId: 'teacher', createdAt: now, updatedAt: now, ...classFields });
    // Already claimed, so the daily rewards dialog does not open over the screen under test.
    await write(`users/${uid}/dailyRewards/${uid}`, { lastClaimedDate: today, currentStreak: 1, claimedDays: [] });
    await write(`leaderboard/${uid}`, { userId: uid, name, role: 'student', level: 3, totalXP, weeklyXP: 10, updatedAt: now });
    await write(`diagnosticResults/${uid}`, { userId: uid, status: 'completed' });
    await write(`managedStudents/${uid}`, { name, teacherId: 'teacher', classroomId: 'c1', avgQuizScore: average, riskLevel: risk, engagementScore: 60, attendance: 85, assignmentCompletion: 70, weakestTopic: 'Annuities', struggles: ['Annuities'], ...classFields });
  }
};

/** Firebase Auth and Firestore emulators. Needs the Firebase CLI on PATH and Java 25 or newer. */
export const firebase = defineService({
  startupTimeout: 180_000,
  shutdownTimeout: 30_000,
  async *start({ signal }) {
    const emulators = spawn('firebase', ['emulators:start', '--project', PROJECT, '--only', 'auth,firestore'], { stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    let failure: Error | undefined;
    const collect = (chunk: Buffer) => { output += chunk.toString(); };
    emulators.stdout.on('data', collect);
    emulators.stderr.on('data', collect);
    emulators.on('error', (error) => { failure = error; });

    try {
      while (!output.includes('All emulators ready')) {
        if (failure) throw failure;
        if (emulators.exitCode !== null) throw new Error(`The Firebase emulators stopped:\n${output}`);
        await delay(200, undefined, { signal });
      }
      await createAccounts();
      yield {};
    } finally {
      if (emulators.exitCode === null && emulators.pid !== undefined) {
        const exited = once(emulators, 'exit');
        emulators.kill('SIGINT');
        await exited;
      }
    }
  },
});
