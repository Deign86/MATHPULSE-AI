# Gates: tutor chat memory, softer scope, and chat controls

Scope: the tutor remembers a student's other chats, stops refusing ordinary messages by keyword, and gains the controls people expect from an AI chat. Baseline: main `502b65a`.

- [x] G1: The tutor gets dated recent chats, related older exchanges and what the student said about themselves, within the size limit
  CHECK: npx vitest run src/utils/chatMemory.test.ts 2>&1 | grep -E "^\s+Tests "
  EXPECT: /Tests\s+\d+ passed \(\d+\)/
  EVIDENCE: Tests 12 passed (12)

- [x] G2: History race after sign-in, account switch, streaming, stop, try again and lost connection behave in the chat provider
  CHECK: npx vitest run src/contexts/ChatProvider.test.tsx 2>&1 | grep -E "^\s+Tests "
  EXPECT: /Tests\s+\d+ passed \(\d+\)/
  EVIDENCE: Tests 11 passed (11)

- [x] G3: Every message reaches the tutor, and a request cannot name another student
  CHECK: cd backend && PYTHONPATH=$PWD python -m pytest -q tests/test_api.py tests/test_chat_context_regression.py 2>&1 | tail -1
  EXPECT: /passed/
  EVIDENCE: whole backend suite 1180 passed; test_ingest_pdf_force_reingest needs huggingface.co, which this machine blocks, so CI covers it

- [x] G4: In a browser against the repository's own rules: memory, privacy, reload, delete, floating tutor, try again, Shift+Enter, stop, service failure
  CHECK: npx e2e run --config e2e.emulator.config.ts tests/e2e-emulator/auth.setup.e2e.ts tests/e2e-emulator/tutor-chat.e2e.ts 2>&1 | grep -E "^\s+Tests "
  EXPECT: /Tests\s+\d+ passed \(\d+\)/
  EVIDENCE: Tests 14 passed (14)

- [x] G5: The rest of the app still passes: frontend unit tests, types, ESLint, anti-slop, production build
  CHECK: npx vitest run 2>&1 | grep -E "^\s+Tests "; npm run typecheck && npm run lint -- --max-warnings=0 && npm run lint:anti-slop && VITE_API_URL=/api npm run build
  EXPECT: /Tests\s+\d+ passed \(\d+\)/
  EVIDENCE: Tests 585 + 461 passed in two shards; typecheck, ESLint, anti-slop and build exited 0

- [ ] G6: The real model recalls an earlier chat, keeps the thread of a chat and helps beyond pure math
  CHECK: npm run test:e2e:live-ai
  EXPECT: /Tests\s+\d+ passed \(\d+\)/
  EVIDENCE: needs the repository's API key, so the CI job "Live AI checks" is the evidence

ABANDON: G6 cannot run before the commit: it needs the repository's Claude API key, which only CI holds. The pull request must not merge until its "Live AI checks" job passes.
