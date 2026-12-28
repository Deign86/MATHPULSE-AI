import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ListTodo, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  assignTaskToStudent,
  deleteTask,
  getUserTasks,
  type TaskPriority,
  type TaskStatus,
} from '../../services/taskService';
import { endOfDay, toDateInput } from '../TaskBoard';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Textarea } from '../ui/textarea';

const STATUS_LABEL = { todo: 'To do', in_progress: 'In progress', completed: 'Done' } satisfies Record<TaskStatus, string>;
const PRIORITIES: readonly TaskPriority[] = ['low', 'medium', 'high'];
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

interface AssignTaskPanelProps {
  studentUid: string;
  studentName: string;
  hasAccount: boolean;
  teacherId: string;
  teacherName: string;
}

export const AssignTaskPanel: React.FC<AssignTaskPanelProps> = ({ studentUid, studentName, hasAccount, teacherId, teacherName }) => {
  const queryClient = useQueryClient();
  const queryKey = ['tasks', studentUid];
  const tasksQuery = useQuery({ queryKey, queryFn: () => getUserTasks(studentUid), enabled: hasAccount });
  const assignedTasks = (tasksQuery.data ?? []).filter((task) => task.assignedBy === teacherId);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [dueDate, setDueDate] = useState(() => toDateInput(new Date(Date.now() + WEEK_MS)));

  const assign = useMutation({
    mutationFn: () => assignTaskToStudent(
      { uid: studentUid },
      { uid: teacherId, name: teacherName },
      { title, description, dueDate: endOfDay(dueDate), priority },
    ),
    onSuccess: () => {
      setTitle('');
      setDescription('');
      toast.success(`Task assigned to ${studentName}`);
      return queryClient.invalidateQueries({ queryKey });
    },
    onError: () => toast.error('Could not assign the task. Please try again.'),
  });

  const remove = useMutation({
    mutationFn: deleteTask,
    onSuccess: () => queryClient.invalidateQueries({ queryKey }),
    onError: () => toast.error('Could not remove the task. Please try again.'),
  });

  return (
    <section aria-label="Tasks" className="bg-white rounded-[20px] p-4 sm:p-6 border border-slate-200 shadow-sm space-y-4">
      <h3 className="flex items-center gap-2 text-[15px] font-bold text-[#1e293b]">
        <ListTodo size={18} className="text-violet-600" /> Tasks for {studentName}
      </h3>

      {!hasAccount ? (
        <p className="text-sm text-slate-500">{studentName} has no account yet. Create one before assigning tasks.</p>
      ) : (
        <>
          <form
            className="grid grid-cols-1 sm:grid-cols-2 gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (title.trim() && dueDate) assign.mutate();
            }}
          >
            <Input aria-label="Task title" placeholder="Task title" value={title} maxLength={120} onChange={(event) => setTitle(event.target.value)} className="sm:col-span-2" />
            <Textarea aria-label="Instructions" placeholder="Instructions (optional)" value={description} maxLength={500} rows={2} onChange={(event) => setDescription(event.target.value)} className="sm:col-span-2" />
            <Input aria-label="Due date" type="date" required value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
            <select
              aria-label="Priority"
              value={priority}
              onChange={(event) => setPriority(PRIORITIES.find((level) => level === event.target.value) ?? 'medium')}
              className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm"
            >
              <option value="low">Low priority</option>
              <option value="medium">Medium priority</option>
              <option value="high">High priority</option>
            </select>
            <Button type="submit" disabled={!title.trim() || assign.isPending} className="sm:col-span-2">
              {assign.isPending ? 'Assigning...' : 'Assign task'}
            </Button>
          </form>

          {tasksQuery.isError && <p role="alert" className="text-sm text-rose-700">This student's tasks could not be loaded.</p>}
          {assignedTasks.length > 0 && (
            <ul className="divide-y divide-slate-100">
              {assignedTasks.map((task) => (
                <li key={task.id} className="flex items-center gap-3 py-2 text-sm">
                  <span className="flex-1 min-w-0 truncate font-semibold text-slate-800">{task.title}</span>
                  <span className="text-xs text-slate-500 shrink-0">due {task.dueDate.toLocaleDateString()}</span>
                  <span className="text-xs font-bold text-violet-700 shrink-0">{STATUS_LABEL[task.status]}</span>
                  <Button size="sm" variant="ghost" aria-label={`Remove "${task.title}"`} onClick={() => remove.mutate(task.id)}>
                    <Trash2 size={14} />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
};
