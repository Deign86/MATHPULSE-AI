# Gates: attachments, editing and renaming in the tutor chat

Scope: a user can attach photos and documents to a tutor message, edit a message they sent, and rename a chat. Baseline: main `3b31dcb`. Voice and sharing are out of scope.

- [x] G1: The model gets the files of the new and earlier messages; another user's file, a damaged, locked, oversized or missing one becomes a note instead of an error
  CHECK: cd backend && PYTHONPATH=$PWD python -m pytest -q tests/test_chat_files.py tests/test_chat_context_regression.py tests/test_api.py 2>&1 | tail -1
  EXPECT: /passed/
  EVIDENCE: 188 passed; whole backend suite 1181 passed, and test_ingest_pdf_force_reingest needs huggingface.co, which this machine blocks, so CI covers it

- [x] G2: Editing drops what followed and answers anew, files travel with their message, and a chosen chat name is never replaced
  CHECK: npx vitest run src/contexts src/services/chatFileService.test.ts src/utils/chatMemory.test.ts 2>&1 | grep -E "^\s+Tests "
  EXPECT: /Tests\s+\d+ passed \(\d+\)/
  EVIDENCE: all passed, as part of G4

- [x] G3: In a browser against the repository's own rules: photo turned upright, files kept after a reload and removed with the chat, edit, rename, floating tutor
  CHECK: npx e2e run --config e2e.emulator.config.ts tests/e2e-emulator/auth.setup.e2e.ts tests/e2e-emulator/tutor-chat.e2e.ts 2>&1 | grep -E "^\s+Tests "
  EXPECT: /Tests\s+\d+ passed \(\d+\)/
  EVIDENCE: Tests 18 passed (18)

- [x] G4: The rest of the app still passes: frontend unit tests, types, ESLint, anti-slop, production build
  CHECK: npx vitest run 2>&1 | grep -E "^\s+Tests "; npm run typecheck && npm run lint -- --max-warnings=0 && npm run lint:anti-slop && VITE_API_URL=/api npm run build
  EXPECT: /Tests\s+\d+ passed \(\d+\)/
  EVIDENCE: Tests 594 + 466 passed in two shards; typecheck, ESLint, anti-slop and build exited 0

- [ ] G5: The real model reads a photo and a PDF and still has them on the next message
  CHECK: npm run test:e2e:live-ai
  EXPECT: /Tests\s+\d+ passed \(\d+\)/
  EVIDENCE: needs the repository's API key, so the CI job "Live AI checks" is the evidence

- [x] G6: The answer of a generated multiple choice question is always one of its options, and a quiz that breaks this is generated again
  CHECK: cd backend && PYTHONPATH=$PWD python -m pytest -q tests/test_chat_context_regression.py tests/test_quiz_token_budget.py tests/test_api.py 2>&1 | tail -1
  EXPECT: /passed/
  EVIDENCE: 186 passed

ABANDON: G5 cannot run before the commit: it needs the repository's Claude API key, which only CI holds. The pull request must not merge until its "Live AI checks" job passes.
