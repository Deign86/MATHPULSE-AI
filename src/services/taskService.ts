import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  serverTimestamp,
  updateDoc,
  where,
  type DocumentData,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { z } from 'zod';
import { toDateSafe } from '../utils/timestamp';

export type TaskPriority = 'low' | 'medium' | 'high';
export type TaskCategory = 'system' | 'custom';
export type TaskStatus = 'todo' | 'in_progress' | 'completed';

export interface TaskRecord {
  id: string;
  userId: string;
  title: string;
  description: string;
  dueDate: Date;
  priority: TaskPriority;
  category: TaskCategory;
  status: TaskStatus;
  /** Teacher who assigned the task; absent on the student's own tasks. */
  assignedBy?: string;
  assignedByName?: string;
  createdAt: Date;
  updatedAt: Date;
}

/** tasks collection document fields read by mapTask; parsing never throws. */
const taskDocContract = z.looseObject({
  userId: z.string().catch(''),
  title: z.string().catch('Untitled Task'),
  description: z.string().catch(''),
  priority: z.enum(['high', 'medium', 'low']).catch('medium'),
  category: z.enum(['system', 'custom']).catch('custom'),
  status: z.enum(['todo', 'in_progress', 'completed']).catch('todo'),
  assignedBy: z.string().optional().catch(undefined),
  assignedByName: z.string().optional().catch(undefined),
});

export const mapTask = (id: string, data: DocumentData): TaskRecord => {
  const parsed = taskDocContract.parse(data);
  return {
    id,
    userId: parsed.userId,
    title: parsed.title,
    description: parsed.description,
    dueDate: toDateSafe(data.dueDate),
    priority: parsed.priority,
    category: parsed.category,
    status: parsed.status,
    assignedBy: parsed.assignedBy,
    assignedByName: parsed.assignedByName,
    createdAt: toDateSafe(data.createdAt),
    updatedAt: toDateSafe(data.updatedAt),
  };
};

export const getUserTasks = async (userId: string): Promise<TaskRecord[]> => {
  const taskQuery = query(collection(db, 'tasks'), where('userId', '==', userId));
  const snap = await getDocs(taskQuery);
  const tasks = snap.docs.map((entry) => mapTask(entry.id, entry.data()));
  tasks.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  return tasks;
};

export const createTask = async (
  userId: string,
  title: string,
  description: string,
  dueDate: Date,
  priority: TaskPriority,
  category: TaskCategory,
  assigner?: { uid: string; name: string },
): Promise<TaskRecord> => {
  const now = new Date();
  const baseFields = {
    userId,
    title: title.trim(),
    description: description.trim(),
    dueDate,
    priority,
    category,
    status: 'todo' as const,
  };

  const assignment = assigner && { assignedBy: assigner.uid, assignedByName: assigner.name };

  const ref = await addDoc(collection(db, 'tasks'), {
    ...baseFields,
    ...assignment,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  return {
    id: ref.id,
    ...baseFields,
    ...assignment,
    createdAt: now,
    updatedAt: now,
  };
};

/** Put a task on a student's board and tell them about it. */
export const assignTaskToStudent = async (
  student: { uid: string },
  teacher: { uid: string; name: string },
  task: Pick<TaskRecord, 'title' | 'description' | 'dueDate' | 'priority'>,
): Promise<TaskRecord> => {
  const created = await createTask(student.uid, task.title, task.description, task.dueDate, task.priority, 'custom', teacher);
  const { notify } = await import('@/features/notifications');
  await notify({
    userId: student.uid,
    type: 'new_assignment',
    title: 'New task from your teacher',
    message: `${created.title}, due ${created.dueDate.toLocaleDateString()}`,
    actionUrl: '/tasks',
    recipientRole: 'student',
  }).catch((error) => console.warn('[taskService] task saved, but the notification failed:', error));
  return created;
};

export const updateTaskStatus = async (taskId: string, status: TaskStatus): Promise<void> => {
  await updateDoc(doc(db, 'tasks', taskId), {
    status,
    updatedAt: serverTimestamp(),
  });
};

export const deleteTask = async (taskId: string): Promise<void> => {
  await deleteDoc(doc(db, 'tasks', taskId));
};

export const updateTask = async (
  taskId: string,
  updates: Partial<Pick<TaskRecord, 'title' | 'description' | 'dueDate' | 'priority' | 'category' | 'status'>>,
): Promise<void> => {
  const payload: DocumentData = {
    updatedAt: serverTimestamp(),
  };

  if (updates.title !== undefined) payload.title = updates.title.trim();
  if (updates.description !== undefined) payload.description = updates.description.trim();
  if (updates.dueDate instanceof Date) payload.dueDate = updates.dueDate;
  if (updates.priority) payload.priority = updates.priority;
  if (updates.category) payload.category = updates.category;
  if (updates.status) payload.status = updates.status;

  await updateDoc(doc(db, 'tasks', taskId), payload);
};
