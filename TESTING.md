# Testing & Verification Index

Single source of truth for how each layer is verified. Commands below mirror `.github/workflows/ci.yml`. Do not re-derive them by trial and error.

## Per-layer commands

| Layer | Command (cwd) | Env / notes | CI job |
|---|---|---|---|
| Frontend unit | `npm test -- --run` (repo root; `package.json` test is `vitest run --passWithNoTests`) | Node 22, `node_modules` installed | Frontend checks (`npm test -- --run`, then typecheck, lint, anti-slop, PWA build) |
| Frontend typecheck | `npm run typecheck` → `tsc --noEmit` (repo root) | Same as above | Frontend checks |
| Frontend lint | `npm run lint -- --max-warnings=0` → `eslint src` (repo root) | Same as above | Frontend checks |
| Frontend anti-slop | `npm run lint:anti-slop` → `oxlint --quiet` (repo root) | Exits nonzero on errors only; warnings are non-blocking | Frontend checks |
| Backend pre-check | `python backend/pre_deploy_check.py` (repo root) | Python 3.12 | Backend checks |
| Backend tests | `cd backend` then `python -m pytest tests/ -v --tb=short` with `PYTHONPATH=<repo>/backend` and UTF-8 mode | No servers/ports (starlette TestClient is in-process) | Backend checks |
| Backend targeted | `python -m pytest backend/tests/<file> -q` (repo root) | Same as above | — |
| Functions lint | `cd functions && npm run lint` (0 errors; 2 pre-existing axios `import/no-named-as-default-member` warnings are accepted) | Node 22, `functions/node_modules` installed | Firebase Functions checks |
| Functions build | `cd functions && npm run build` → `tsc` | Same as above | Firebase Functions checks + deploy predeploy |
| Functions tests | `cd functions && npm test` → build + `node --test "lib/**/*.test.js"` | Emulator-gated files (`*.emulator.test.ts`, `realtimeDatabaseRules.test.ts`) assert the `demo-mathpulse` project identity and SKIP when absent — 0 failures expected without emulators | Validate Functions (deploy workflow); PR CI runs the same suite UNDER emulators |
| Guided-tour browser smoke | `node tests/browser/student-tour-smoke.mjs` (repo root) | Starts its own Vite server on 5187; Edge via Playwright (`TOUR_BROWSER_CHANNEL` to change); `TOUR_VIEWPORT=<name>` runs one size | No CI job — manual only |
| Layout audit, sign-in page | `node tests/browser/layout-audit-login.mjs [outDir]` (repo root) | Dev server on `127.0.0.1:5174` (`LAYOUT_AUDIT_ORIGIN` to change); 8 sizes, touch up to 1024px; ~1 min per size | No CI job — manual only |
| Layout audit, signed-in app | Open `/tests/browser/layout-audit.html` on the dev server after signing in; `__runPlan`, `__sum`, `__touchSweep`, `__guideRun` | Method and caveats: `docs/responsive-layout-guide.md` (never include Quiz Battle on a real account; don't edit files during a run) | No CI job — manual only |
| E2E | `e2e list`, `e2e run --exclude-tag known-bug [--max-failures N --workers 1] [files...]` (repo root, e2e-inc/e2e v0.26.1 with @e2e-dev/web 0.17.2; Node 22.22.3+ or 24.8+). `known-bug` tests assert correct behavior for open bugs and fail until fixed; `--tag <role or area>` narrows a run | Needs: `E2E_USER_{STUDENT,STUDENT2,TEACHER,ADMIN}_{USERNAME,PASSWORD}` (`tests/e2e/auth.setup.e2e.ts` signs each in once and saves a session), ports 5173/8000 free, backend on `:8000` started with `FIREBASE_SERVICE_ACCOUNT_FILE=.secrets/firebase-service-account.json`, ChatGPT login serving the agent model (`e2e models openai` to check). The app writes to the live Firebase project: tests only create `E2E-`-named data on the e2e accounts. Report: `.e2e/report.json` + `.e2e/artifacts/` | No CI job — manual only |
| E2E (emulators) | `npm run test:e2e:emulator`, or `npx e2e run --config e2e.emulator.config.ts <file>:<line>` for one test. Covers tasks, friends, flashcards, learning-plan notice, risk override, task assignment, resume, class report, question editing and the Word import picker | Firebase CLI on PATH, Java 25+, ports 5174/8080/9099 free. No accounts, secrets or AI model: it runs the repository's `firestore.rules` on local emulators, and AI and upload replies are stubbed with `browser.route` | CI job `End-to-end checks` |

## Worktree setup (fresh worktrees have NO node_modules)

After `git worktree add`, before running any Node toolchain or committing in the worktree:

```powershell
npm ci --legacy-peer-deps  # repo root of the worktree (and cd functions && npm ci --legacy-peer-deps if touching functions)
Test-Path -LiteralPath "node_modules\.bin\tsc"  # must be True before typecheck/lint/test
```

`--legacy-peer-deps` matches CI, which installs both the root and `functions/` with it. Without it the root install fails with `ERESOLVE`: `@capacitor-firebase/authentication@7.5.0` has an optional `firebase@^11.2.0` peer, and the app is on `firebase@12`.

Commits from a worktree run the main checkout's pre-commit hook (`.git/hooks/pre-commit`, installed from `scripts/git-hooks/pre-commit`). It runs `npx oxlint --quiet` from the worktree root, which needs that worktree's `node_modules`: `oxlint`, plus `@oxlint/plugins` for the vendored anti-slop plugin.

The system Python environment works across worktrees (no venv in this repo). Never run `npm run dev`, vite preview, emulators, or E2E suites in parallel lanes — browser automation and dev ports are exclusive to one lane at a time.

## CI triage recipe (PowerShell-safe)

```powershell
gh pr checks <n>                              # all checks for a PR
gh pr view <n> --json state,mergeable,mergeStateStatus
gh run list --workflow "<name>" --branch main --limit 5
gh run view --job <jobId> --log-failed        # failed-step logs only
```

Do NOT use `gh run view ... --json ... --jq ...` with inline quotes in PowerShell (`accepts at most 1 arg(s)`). Prefer `--log-failed` over full logs.

## Gate checks (unlazy `GATES.md`)

- Status only: `node <skill-dir>/scripts/gate-check.mjs GATES.md --status` (read-only; never executes CHECK lines).
- Full mode EXECUTES every `CHECK:` line — dangerous when a CHECK runs a test suite (e.g. `npx e2e run` timed out a batch). Prefer targeted runs, or mark outcomes ABANDONED with reason instead of executing expensive gates.
- The pre-commit hook verifies `GATES.md`; prose edits are safe, gate checkboxes must reflect actually-run evidence.

## Frontend test hygiene (`src/test-setup.ts`)

- The global setup spies on Firebase SDK namespaces (`getAuth`, Firestore fns, …) via `vi.spyOn` so no real app initializes. These spies live for the whole test file.
- NEVER call `vi.restoreAllMocks()` in a test file that needs Firebase behavior afterwards — it restores the setup spies to the real SDK mid-file (e.g. real `getAuth()` then throws "No Firebase App", failing all later tests in that file). Prefer `vi.unstubAllGlobals()` for `stubGlobal` cleanup and `mockReset()`/`mockClear()` on your own spies.
- Follow the established pattern: `vi.spyOn` service boundaries (never `vi.mock` modules — the anti-slop `no-module-mocking` rule rejects it), `// SAFETY:` before any type assertion.
