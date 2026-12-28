import { Timestamp } from 'firebase/firestore';
import { describe, expect, it } from 'vitest';
import { mapTask } from './taskService';

describe('mapTask', () => {
  it('reads real Firestore timestamps', () => {
    const due = new Date('2099-01-05T10:00:00Z');
    const stored = { userId: 'ana', title: 'Homework', status: 'in_progress', dueDate: Timestamp.fromDate(due), createdAt: Timestamp.fromDate(due) };
    expect(mapTask('t1', stored)).toMatchObject({ id: 't1', title: 'Homework', status: 'in_progress', dueDate: due, createdAt: due });
  });
});
