export type TaskStatus = 'active' | 'postponed' | 'completed' | 'cancelled';

export type TaskHistoryEntry = {
  at: string;
  action: TaskAction['type'];
  before: { status: TaskStatus; date: string; time: string };
  after: { status: TaskStatus; date: string; time: string };
};

export type TaskWithLifecycle = {
  status: TaskStatus;
  date: string;
  time: string;
  history: TaskHistoryEntry[];
};

export type TaskAction =
  | { type: 'complete' | 'uncomplete' | 'postpone' | 'resume' | 'cancel' | 'restore' }
  | { type: 'move'; date: string; time: string }
  | { type: 'edit-schedule'; date: string; time: string };

export function migrateTaskStatus(task: { status?: TaskStatus | 'deferred'; completed?: boolean }): TaskStatus {
  if (task.status === 'deferred') return 'postponed';
  return task.status ?? (task.completed ? 'completed' : 'active');
}

export function transitionTask<T extends TaskWithLifecycle>(task: T, action: TaskAction, at = new Date().toISOString()): T {
  let status = task.status;
  let date = task.date;
  let time = task.time;
  switch (action.type) {
    case 'complete':
      if (status !== 'active' && status !== 'postponed') return task;
      status = 'completed';
      break;
    case 'uncomplete':
      if (status !== 'completed') return task;
      status = 'active';
      break;
    case 'postpone':
      if (status !== 'active') return task;
      status = 'postponed';
      break;
    case 'resume':
      if (status !== 'postponed') return task;
      status = 'active';
      break;
    case 'cancel':
      if (status !== 'active' && status !== 'postponed') return task;
      status = 'cancelled';
      break;
    case 'restore':
      if (status !== 'cancelled') return task;
      status = 'active';
      break;
    case 'move':
      if (status === 'cancelled') return task;
      date = action.date;
      time = action.time;
      if (status === 'postponed' || status === 'completed') status = 'active';
      break;
    case 'edit-schedule':
      date = action.date;
      time = action.time;
      break;
  }
  if (status === task.status && date === task.date && time === task.time) return task;
  return {
    ...task,
    status,
    date,
    time,
    history: [...task.history, {
      at,
      action: action.type,
      before: { status: task.status, date: task.date, time: task.time },
      after: { status, date, time },
    }],
  };
}

export function taskProgress(tasks: { status: TaskStatus }[]) {
  const eligible = tasks.filter((task) => task.status !== 'cancelled');
  const completed = eligible.filter((task) => task.status === 'completed').length;
  return {
    completed,
    total: eligible.length,
    percent: eligible.length ? Math.round(completed * 100 / eligible.length) : 0,
  };
}
