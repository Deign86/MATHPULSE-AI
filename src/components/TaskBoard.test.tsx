/** @vitest-environment jsdom */
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as taskServiceNs from '../services/taskService';
import type { TaskRecord } from '../services/taskService';
import TaskBoard, { endOfDay, toDateInput } from './TaskBoard';

const task = (overrides: Partial<TaskRecord>): TaskRecord => ({
  id: 'task-1', userId: 'ana', title: 'Own task', description: '', dueDate: new Date(2099, 0, 5), priority: 'medium',
  category: 'custom', status: 'todo', createdAt: new Date(), updatedAt: new Date(), ...overrides,
});

const load = vi.spyOn(taskServiceNs, 'getUserTasks');
const create = vi.spyOn(taskServiceNs, 'createTask');
const setStatus = vi.spyOn(taskServiceNs, 'updateTaskStatus');

beforeEach(() => {
  load.mockReset().mockResolvedValue([
    task({}),
    task({ id: 'task-2', title: 'Homework', assignedBy: 'teacher-1', assignedByName: 'Ms. Cruz' }),
    task({ id: 'task-3', title: 'Finished', status: 'completed', dueDate: new Date(2020, 0, 1) }),
  ]);
  create.mockReset().mockResolvedValue(task({ id: 'task-4' }));
  setStatus.mockReset().mockResolvedValue();
});
afterEach(cleanup);

const renderBoard = () => render(
  <QueryClientProvider client={new QueryClient()}><TaskBoard userId="ana" /></QueryClientProvider>,
);

describe('TaskBoard', () => {
  it('puts each task in its column and protects teacher tasks from deletion', async () => {
    renderBoard();
    const todo = screen.getByRole('region', { name: 'To do' });
    expect(await within(todo).findByText('Homework')).toBeInTheDocument();
    expect(within(todo).getByText('Ms. Cruz')).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Done' })).getByText('Finished')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete "Own task"' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete "Homework"' })).not.toBeInTheDocument();
    expect(screen.queryByText(/Overdue/)).not.toBeInTheDocument();
  });

  it('moves a task by button and by drag and drop', async () => {
    renderBoard();
    fireEvent.click(await screen.findByRole('button', { name: 'Move "Homework" to In progress' }));
    await waitFor(() => expect(setStatus).toHaveBeenCalledWith('task-2', 'in_progress'));

    const card = (await screen.findByText('Own task')).closest('li');
    if (!card) throw new Error('task card missing');
    fireEvent.dragStart(card);
    fireEvent.drop(screen.getByRole('region', { name: 'Done' }));
    await waitFor(() => expect(setStatus).toHaveBeenCalledWith('task-1', 'completed'));
  });

  it('adds a task due at the end of the chosen day', async () => {
    renderBoard();
    fireEvent.change(screen.getByLabelText('New task'), { target: { value: 'Read module 2' } });
    fireEvent.change(screen.getByLabelText('Due date'), { target: { value: '2099-02-03' } });
    fireEvent.click(screen.getByRole('button', { name: /Add task/ }));
    await waitFor(() => expect(create).toHaveBeenCalledWith('ana', 'Read module 2', '', endOfDay('2099-02-03'), 'medium', 'custom'));
    expect(toDateInput(endOfDay('2099-02-03'))).toBe('2099-02-03');
  });

  it('says so when tasks cannot be loaded', async () => {
    load.mockRejectedValue(new Error('offline'));
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <TaskBoard userId="ana" />
      </QueryClientProvider>,
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be loaded');
  });
});
