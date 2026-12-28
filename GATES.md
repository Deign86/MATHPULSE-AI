# Gates: close the gaps between the app and its published specification

Scope: compared with the project's requirements (work breakdown 1.2.1, 1.3.4, 1.4.4, 1.5.1, 1.5.4, 1.6.4, 1.7.3, 1.7.4 and Figures 10 and 13), some features were missing and some existing ones were blocked by the Firestore rules. Baseline: main `b0d332d`. `$EMU` is a script that runs the given test files under the Firestore and Realtime Database emulators.

- [x] G1: Rules: a teacher can work the at-risk checklist and lift a pause, a student cannot; teacher quiz settings and admin system config are reachable; overrides, friend requests, tasks and assigned modules are private to the right people
  CHECK: bash $EMU "lib/firestoreRules*.test.js" >/dev/null; grep -E "^# (pass|fail) " /tmp/o/ftest | tr '\n' ' '
  EXPECT: /# fail 0/
  EVIDENCE: rules tests passed within the full functions run (exit 0), including the new missing-record test

- [x] G2: All Cloud Functions tests pass under the emulators
  CHECK: bash $EMU '"lib/**/*.test.js"' | head -1
  EXPECT: functions tests 0
  EVIDENCE: functions tests 0

- [x] G3: Frontend unit tests pass, including the new task, friend, flashcard, override, PDF and question-editing suites
  CHECK: npx vitest run 2>&1 | grep -E "^\s+Tests "
  EXPECT: /Tests\s+\d+ passed \(\d+\)/
  EVIDENCE: Test Files 166 passed (166); Tests 1045 passed (1045)

- [x] G4: Word class records and flashcards work in the backend
  CHECK: cd backend && PYTHONPATH=$PWD $PY -m pytest -q -p no:cacheprovider tests/test_docx_class_records.py tests/test_practice_flashcards.py 2>&1 | tail -1
  EXPECT: /passed/
  EVIDENCE: 5 passed (Word import) and 3 passed (flashcards)

- [x] G5: TypeScript compiles
  CHECK: npm run typecheck >/dev/null 2>&1 && echo TYPECHECK_OK
  EXPECT: TYPECHECK_OK
  EVIDENCE: TYPECHECK_OK

- [x] G6: ESLint passes with no warnings
  CHECK: npm run lint -- --max-warnings=0 >/dev/null 2>&1 && echo ESLINT_OK
  EXPECT: ESLINT_OK
  EVIDENCE: ESLINT_OK

- [x] G7: Anti-slop oxlint passes
  CHECK: npm run lint:anti-slop >/dev/null 2>&1 && echo OXLINT_OK
  EXPECT: OXLINT_OK
  EVIDENCE: OXLINT_OK

- [x] G8: Production build succeeds
  CHECK: VITE_API_URL=/api npm run build >/dev/null 2>&1 && echo BUILD_OK
  EXPECT: BUILD_OK
  EVIDENCE: BUILD_OK; validate:pwa outcome PASSED

- [x] G9: The new screens render without errors or horizontal overflow at 390px and 1280px in Chromium
  EVIDENCE: Chromium against local Auth and Firestore emulators with the real rules: dashboard, tasks and friends at 390, 768 and 1280px had scroll overflow 0 and no page errors; class report download, risk override, task assignment and resume were driven at 1280px and the saved documents read back

- [x] G10: Each new feature works end to end in a browser against the repository's own rules
  CHECK: npm run test:e2e:emulator 2>&1 | grep -E "^\s+Tests "
  EXPECT: /Tests\s+\d+ passed \(\d+\)/
  EVIDENCE: Tests 22 passed (22); putting the old achievement bug back makes the friend-badge test fail
