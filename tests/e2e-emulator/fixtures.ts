import { test as base } from '@e2e-dev/web';
import * as firestore from './firebaseEmulators.ts';

/** Reads and writes the emulator as an administrator, past the rules. */
type Database = Pick<typeof firestore, 'write' | 'read' | 'list'>;

/** Every test starts from the same freshly seeded class, so it can run alone and in any order. */
export const test = base.extend<{ db: Database }>({
  db: [async ({}, use) => {
    await firestore.reset();
    await use(firestore);
  }, { auto: true }],
});
