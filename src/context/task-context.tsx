import Storage from 'expo-sqlite/kv-store';
import { createContext, type Dispatch, type ReactNode, type SetStateAction, useContext, useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { migrateTaskStatus, type TaskHistoryEntry, type TaskStatus } from '../utils/task-status';

export type TaskCategory = 'work' | 'study' | 'sport' | 'health' | 'home' | 'shopping' | 'finance' | 'rest' | 'meeting' | 'personal' | 'other';
export type TaskPriority = 'low' | 'normal' | 'high';
export type TaskIcon = TaskCategory;

export type Task = {
  id: string;
  title: string;
  description: string;
  date: string;
  time: string;
  icon: TaskIcon;
  category: TaskCategory;
  priority: TaskPriority;
  status: TaskStatus;
  history: TaskHistoryEntry[];
};

export type TaskDraft = Pick<Task, 'title' | 'description' | 'date' | 'time' | 'icon' | 'category' | 'priority'>;

export const TASKS_STORAGE_KEY = 'dailyflow.tasks.v1';
export const taskCategoryKeys: TaskCategory[] = ['work', 'study', 'sport', 'health', 'home', 'shopping', 'finance', 'rest', 'meeting', 'personal', 'other'];

type StoredTask = Omit<Partial<Task>, 'status'> & { status?: TaskStatus | 'deferred'; completed?: boolean };

export const normalizeTask = (rawTask: StoredTask, index: number): Task => {
  const category = rawTask.category && taskCategoryKeys.includes(rawTask.category) ? rawTask.category : 'other';
  const { completed, ...preservedFields } = rawTask;
  return {
    ...preservedFields,
    id: rawTask.id ?? `task-${Date.now()}-${index}`,
    title: rawTask.title ?? '',
    description: rawTask.description ?? '',
    date: rawTask.date ?? new Date().toISOString().slice(0, 10),
    time: rawTask.time ?? '09:00 – 10:00',
    icon: rawTask.icon && taskCategoryKeys.includes(rawTask.icon) ? rawTask.icon : category,
    category,
    priority: rawTask.priority ?? 'normal',
    status: migrateTaskStatus({ status: rawTask.status, completed }),
    history: Array.isArray(rawTask.history) ? rawTask.history : [],
  };
};

type TaskContextValue = {
  tasks: Task[];
  setTasks: Dispatch<SetStateAction<Task[]>>;
  isTasksLoaded: boolean;
};

const TaskContext = createContext<TaskContextValue | null>(null);

export function TaskProvider({ children }: { children: ReactNode }) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [isTasksLoaded, setTasksLoaded] = useState(false);
  const writeQueue = useRef(Promise.resolve());

  useEffect(() => {
    let isMounted = true;
    Storage.getItem(TASKS_STORAGE_KEY)
      .then((serializedTasks) => {
        if (!isMounted) return;
        if (!serializedTasks) {
          setTasks([]);
        } else {
          try {
            const parsedTasks = JSON.parse(serializedTasks) as StoredTask[];
            if (!Array.isArray(parsedTasks)) throw new Error('Invalid task list');
            setTasks(parsedTasks.map(normalizeTask));
          } catch {
            Alert.alert('Ошибка загрузки', 'Не удалось прочитать сохранённые задачи. Данные не будут перезаписаны.');
            return;
          }
        }
        setTasksLoaded(true);
      })
      .catch(() => {
        if (isMounted) Alert.alert('Ошибка загрузки', 'Не удалось открыть хранилище задач.');
      });

    return () => { isMounted = false; };
  }, []);

  useEffect(() => {
    if (!isTasksLoaded) return;
    const snapshot = JSON.stringify(tasks);
    writeQueue.current = writeQueue.current.then(() => Storage.setItem(TASKS_STORAGE_KEY, snapshot)).catch(() => {
      Alert.alert('Ошибка сохранения', 'Не удалось сохранить задачи на устройстве.');
    });
  }, [isTasksLoaded, tasks]);

  return <TaskContext.Provider value={{ tasks, setTasks, isTasksLoaded }}>{children}</TaskContext.Provider>;
}

export function useTasks() {
  const context = useContext(TaskContext);
  if (!context) throw new Error('useTasks must be used within TaskProvider');
  return context;
}
