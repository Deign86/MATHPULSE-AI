import type { E2EConfig } from 'e2e';
import { web } from '@e2e-dev/web';
import { firebase } from './tests/e2e-emulator/firebaseEmulators.ts';

// Runs the app against local Firebase emulators with the repository's own firestore.rules, so these
// tests need no accounts, secrets or AI model and never touch the live project. The AI backend is not
// started: a test that needs it answers the request with browser.route.
export default {
  tests: 'tests/e2e-emulator/**/*.e2e.ts',
  services: { firebase },
  // Every test resets the one shared emulator, so tests may not overlap.
  workers: 1,
  assertionTimeout: 15_000,
  targets: [
    {
      engine: web({ viewport: { width: 1280, height: 900 } }),
      app: {
        url: 'http://127.0.0.1:5174',
        command: {
          executable: 'node',
          args: ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5174', '--strictPort'],
          env: {
            VITE_USE_FIREBASE_EMULATORS: 'true',
            VITE_API_URL: 'http://127.0.0.1:8000',
            VITE_FIREBASE_API_KEY: 'demo',
            VITE_FIREBASE_AUTH_DOMAIN: 'localhost',
            VITE_FIREBASE_PROJECT_ID: 'demo-mathpulse',
            VITE_FIREBASE_STORAGE_BUCKET: 'demo-mathpulse.appspot.com',
            VITE_FIREBASE_MESSAGING_SENDER_ID: '1',
            VITE_FIREBASE_APP_ID: '1:1:web:1',
          },
          log: '.e2e/logs/app-emulator.log',
          startupTimeout: 180_000,
        },
      },
    },
  ],
  credentials: {
    ana: { username: 'ana@example.test', password: 'emulator-only' },
    ben: { username: 'ben@example.test', password: 'emulator-only' },
    teacher: { username: 'teacher@example.test', password: 'emulator-only' },
  },
} as const satisfies E2EConfig;
