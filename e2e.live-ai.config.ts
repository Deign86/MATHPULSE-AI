import type { E2EConfig } from 'e2e';
import emulatorConfig from './e2e.emulator.config.ts';
import { backend } from './tests/e2e-live-ai/backend.ts';

// The emulator suite's app and accounts, plus the real backend generating with the real Claude API.
// Every run spends API credit; TESTING.md has the cost.
export default {
  ...emulatorConfig,
  tests: ['tests/e2e-emulator/auth.setup.e2e.ts', 'tests/e2e-live-ai/**/*.e2e.ts'],
  timeout: 240_000,
  services: { ...emulatorConfig.services, backend },
} as const satisfies E2EConfig;
