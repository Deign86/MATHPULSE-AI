import { execFile, spawn } from 'node:child_process';
import { generateKeyPairSync } from 'node:crypto';
import { once } from 'node:events';
import { mkdir, mkdtemp, open, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { promisify } from 'node:util';
import { defineService } from 'e2e';

const PYTHON = process.env.E2E_PYTHON ?? 'python';
const BACKEND = path.resolve('backend');
const CURRICULUM = path.resolve('tests/e2e-live-ai/curriculum');
const LOG = path.resolve('.e2e/logs/backend.log');
const PROJECT = 'demo-mathpulse';

/** The Admin SDK insists on a service account even for the emulators, so it gets one no real project knows. */
const throwawayServiceAccount = (): string => JSON.stringify({
  type: 'service_account',
  project_id: PROJECT,
  private_key: generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' }),
  client_email: `e2e@${PROJECT}.iam.gserviceaccount.com`,
  token_uri: 'https://oauth2.googleapis.com/token',
});

/**
 * The real FastAPI backend, calling the real Claude API, on the Firebase emulators. Needs ANTHROPIC_API_KEY
 * and a Python with backend/requirements.txt installed (E2E_PYTHON names one that is not `python`).
 */
export const backend = defineService({
  startupTimeout: 300_000,
  shutdownTimeout: 30_000,
  async *start({ signal }) {
    if (!process.env.ANTHROPIC_API_KEY) throw new Error('Set ANTHROPIC_API_KEY: these tests generate with the real Claude API.');
    const vectorstore = await mkdtemp(path.join(tmpdir(), 'mathpulse-vectorstore-'));
    const env = {
      ...process.env,
      PYTHONPATH: [BACKEND, process.env.PYTHONPATH].filter(Boolean).join(path.delimiter),
      MODEL_PROFILE: 'prod', // the models students and teachers get
      EMBEDDING_MODEL: 'BAAI/bge-small-en-v1.5',
      CURRICULUM_VECTORSTORE_DIR: vectorstore,
      FIREBASE_AUTH_PROJECT_ID: PROJECT,
      FIREBASE_SERVICE_ACCOUNT_JSON: throwawayServiceAccount(),
      FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099',
      FIRESTORE_EMULATOR_HOST: '127.0.0.1:8080',
      CORS_ORIGINS: 'http://127.0.0.1:5174',
    };
    await promisify(execFile)(PYTHON, ['scripts/ingest_curriculum.py', '--data-dir', CURRICULUM, '--vectorstore-dir', vectorstore], { cwd: BACKEND, env, signal });

    await mkdir(path.dirname(LOG), { recursive: true });
    const log = await open(LOG, 'w');
    const server = spawn(PYTHON, ['-m', 'uvicorn', 'main:app', '--host', '127.0.0.1', '--port', '8000'], { cwd: BACKEND, env, stdio: ['ignore', log.fd, log.fd] });
    try {
      // /health answers before the curriculum index is loaded, which the first lesson would then wait for.
      while (!(await fetch('http://127.0.0.1:8000/api/rag/health', { signal }).then((response) => response.ok, () => false))) {
        if (server.exitCode !== null) throw new Error(`The backend stopped. See ${LOG}`);
        await delay(500, undefined, { signal });
      }
      yield {};
    } finally {
      if (server.exitCode === null && server.pid !== undefined) {
        const exited = once(server, 'exit');
        server.kill('SIGINT');
        await exited;
      }
      await log.close();
      await rm(vectorstore, { recursive: true, force: true });
    }
  },
});
