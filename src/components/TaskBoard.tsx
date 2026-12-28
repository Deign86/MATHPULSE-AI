import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, CalendarDays, GraduationCap, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  createTask,
  deleteTask,
  getUserTasks,
  updateTaskStatus,
  type TaskPriority,
  type TaskRecord,
  type TaskStatus,
} from '../services/taskService';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Skeleton } from './ui/skeleton';

const COLUMNS = [
  { status: 'todo', title: 'To do', accent: 'border-t-sky-500' },
  { status: 'in_progress', title: 'In progress', accent: 'border-t-amber-500' },
  { status: 'completed', title: 'Done', accent: 'border-t-emerald-500' },
] as const satisfies readonly { status: TaskStatus; title: string; accent: string }[];

const PRIORITY_STYLE = {
  high: 'bg-rose-50 text-rose-700',
  medium: 'bg-amber-50 text-amber-700',
  low: 'bg-slate-100 text-slate-600',
} satisfies Record<TaskPriority, string>;

/** `<input type="date">` value to the end of that local day. */
export const endOfDay = (dateInput: string): Date => new Date(`${dateInput}T23:59:59`);

/** Local calendar day as `YYYY-MM-DD`, for `<input type="date">`. */
export const toDateInput = (date: Date): string =>
  [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');

interface TaskBoardProps {
  userId: string;
}

const TaskBoard: React.FC<TaskBoardProps> = ({ userId }) => {
  const queryClient = useQueryClient();
  const queryKey = ['tasks', userId];
  const tasksQuery = useQuery({ queryKey, queryFn: () => getUserTasks(userId), enabled: Boolean(userId) });
  const tasks = tasksQuery.data ?? [];

  const [title, setTitle] = useState('');
  const [dueDate, setDueDate] = useState(() => toDateInput(new Date()));
  const [draggedId, setDraggedId] = useState<string | null>(null);

  const refresh = () => queryClient.invalidateQueries({ queryKey });

  const move = useMutation({
    mutationFn: ({ task, status }: { task: TaskRecord; status: TaskStatus }) => updateTaskStatus(task.id, status),
    onMutate: ({ task, status }) => {
      queryClient.setQueryData<TaskRecord[]>(queryKey, (current = []) =>
        current.map((entry) => (entry.id === task.id ? { ...entry, status } : entry)));
    },
    onError: () => toast.error('Could not move the task. Please try again.'),
    onSettled: refresh,
  });

  const add = useMutation({
    mutationFn: () => createTask(userId, title, '', endOfDay(dueDate), 'medium', 'custom'),
    onSuccess: () => {
      setTitle('');
      return refresh();
    },
    onError: () => toast.error('Could not add the task. Please try again.'),
  });

  const remove = useMutation({
    mutationFn: (task: TaskRecord) => deleteTask(task.id),
    onSuccess: refresh,
    onError: () => toast.error('Could not delete the task. Please try again.'),
  });

  const handleDrop = (status: TaskStatus) => {
    const task = tasks.find((entry) => entry.id === draggedId);
    setDraggedId(null);
    if (task && task.status !== status) move.mutate({ task, status });
  };

  return (
    <div className="px-5 sm:px-8 xl:px-12 py-4 sm:py-6 max-w-7xl mx-auto w-full space-y-5">
      <header>
        <h1 className="text-xl sm:text-2xl font-display font-bold text-[#0a1628]">My tasks</h1>
        <p className="text-sm text-[#5a6578]">Tasks from your teacher and your own to-dos, in one place.</p>
      </header>

      <form
        data-tour="tasks-add"
        className="flex flex-col sm:flex-row gap-2 bg-white border border-[#dde3eb] rounded-2xl p-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (title.trim() && dueDate) add.mutate();
        }}
      >
        <Input
          aria-label="New task"
          placeholder="Add a task, for example: Finish the functions worksheet"
          value={title}
          maxLength={120}
          onChange={(event) => setTitle(event.target.value)}
          className="flex-1"
        />
        <Input
          aria-label="Due date"
          type="date"
          required
          value={dueDate}
          onChange={(event) => setDueDate(event.target.value)}
          className="sm:w-44"
        />
        <Button type="submit" disabled={!title.trim() || add.isPending}>
          <Plus size={16} /> Add task
        </Button>
      </form>

      {tasksQuery.isError && (
        <p role="alert" className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-4 py-3">
          Your tasks could not be loaded.{' '}
          <button type="button" className="font-bold underline" onClick={() => void tasksQuery.refetch()}>Try again</button>
        </p>
      )}

      <div data-tour="tasks-board" className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {COLUMNS.map((column, columnIndex) => {
          const columnTasks = tasks
            .filter((task) => task.status === column.status)
            .sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime());
          const previous = COLUMNS[columnIndex - 1];
          const next = COLUMNS[columnIndex + 1];
          return (
            <section
              key={column.status}
              aria-label={column.title}
              onDragOver={(event) => event.preventDefault()}
              onDrop={() => handleDrop(column.status)}
              className={`bg-[#f7f9fc] border border-[#dde3eb] border-t-4 ${column.accent} rounded-2xl p-3 min-h-32 md:min-h-64`}
            >
              <h2 className="flex items-center justify-between text-sm font-bold text-[#0a1628] mb-3 px-1">
                {column.title}
                <span className="text-xs text-[#5a6578] tabular-nums">{columnTasks.length}</span>
              </h2>
              {tasksQuery.isLoading ? (
                <Skeleton className="h-20 w-full rounded-xl" />
              ) : columnTasks.length === 0 ? (
                <p className="text-xs text-[#5a6578] px-1">Nothing here.</p>
              ) : (
                <ul className="space-y-2">
                  {columnTasks.map((task) => {
                    const overdue = task.status !== 'completed' && task.dueDate.getTime() < Date.now();
                    return (
                      <li
                        key={task.id}
                        draggable
                        onDragStart={() => setDraggedId(task.id)}
                        onDragEnd={() => setDraggedId(null)}
                        className="bg-white border border-[#dde3eb] rounded-xl p-3 shadow-xs md:cursor-grab"
                      >
                        <p className="text-sm font-bold text-[#0a1628] break-words">{task.title}</p>
                        {task.description && <p className="text-xs text-[#5a6578] mt-1 break-words">{task.description}</p>}
                        <div className="flex flex-wrap items-center gap-1.5 mt-2 text-[11px] font-semibold">
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md ${overdue ? 'bg-rose-50 text-rose-700' : 'bg-slate-100 text-slate-600'}`}>
                            <CalendarDays size={12} /> {overdue ? 'Overdue: ' : ''}{task.dueDate.toLocaleDateString()}
                          </span>
                          <span className={`px-2 py-0.5 rounded-md capitalize ${PRIORITY_STYLE[task.priority]}`}>{task.priority}</span>
                          {task.assignedBy && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-violet-50 text-violet-700">
                              <GraduationCap size={12} /> {task.assignedByName || 'Teacher'}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1 mt-2">
                          {previous && (
                            <Button size="sm" variant="ghost" aria-label={`Move "${task.title}" to ${previous.title}`} onClick={() => move.mutate({ task, status: previous.status })}>
                              <ArrowLeft size={14} />
                            </Button>
                          )}
                          {next && (
                            <Button size="sm" variant="outline" aria-label={`Move "${task.title}" to ${next.title}`} onClick={() => move.mutate({ task, status: next.status })}>
                              {next.title} <ArrowRight size={14} />
                            </Button>
                          )}
                          {!task.assignedBy && (
                            <Button size="sm" variant="ghost" className="ml-auto text-slate-500 hover:text-rose-600" aria-label={`Delete "${task.title}"`} onClick={() => remove.mutate(task)}>
                              <Trash2 size={14} />
                            </Button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
};

export default TaskBoard;
