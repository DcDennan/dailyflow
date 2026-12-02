import * as Haptics from 'expo-haptics';
import { useFocusEffect } from 'expo-router';
import Storage from 'expo-sqlite/kv-store';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  AppState,
  Easing,
  Keyboard,
  KeyboardAvoidingView,
  LayoutAnimation,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import { migrateTaskStatus, taskProgress, transitionTask, type TaskAction, type TaskHistoryEntry, type TaskStatus } from '../utils/task-status';
import { settleSheetDismiss } from '../utils/sheet-dismiss';

type TaskCategory = 'work' | 'study' | 'sport' | 'health' | 'home' | 'shopping' | 'finance' | 'rest' | 'meeting' | 'personal' | 'other';
type TaskPriority = 'low' | 'normal' | 'high';
type TaskIcon = TaskCategory;

type Task = {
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

type FormMode = 'edit' | 'move' | 'restore' | 'resume' | 'uncomplete';
type TaskDraft = Pick<Task, 'title' | 'description' | 'date' | 'time' | 'icon' | 'category' | 'priority'>;

const TASKS_STORAGE_KEY = 'dailyflow.tasks.v1';
const dayLabels = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const monthNames = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const monthNamesNominative = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
const taskCategories: { key: TaskCategory; label: string }[] = [
  { key: 'work', label: 'Работа' },
  { key: 'study', label: 'Учёба' },
  { key: 'sport', label: 'Спорт' },
  { key: 'health', label: 'Здоровье' },
  { key: 'home', label: 'Дом' },
  { key: 'shopping', label: 'Покупки' },
  { key: 'finance', label: 'Финансы' },
  { key: 'rest', label: 'Отдых' },
  { key: 'meeting', label: 'Встречи' },
  { key: 'personal', label: 'Личное' },
  { key: 'other', label: 'Другое' },
];
const priorityLabels: Record<TaskPriority, string> = { low: 'Низкий', normal: 'Обычный', high: 'Высокий' };
const priorityColors: Record<TaskPriority, string> = { low: '#85858D', normal: '#7AE5C0', high: '#D9828B' };
const taskIconNames = {
  work: { ios: 'briefcase', android: 'work', web: 'work' },
  study: { ios: 'book', android: 'menu_book', web: 'menu_book' },
  sport: { ios: 'figure.run', android: 'fitness_center', web: 'fitness_center' },
  health: { ios: 'heart', android: 'favorite_border', web: 'favorite_border' },
  home: { ios: 'house', android: 'home', web: 'home' },
  shopping: { ios: 'cart', android: 'shopping_cart', web: 'shopping_cart' },
  finance: { ios: 'creditcard', android: 'account_balance_wallet', web: 'account_balance_wallet' },
  rest: { ios: 'leaf', android: 'park', web: 'park' },
  meeting: { ios: 'person.2', android: 'groups', web: 'groups' },
  personal: { ios: 'person', android: 'person_outline', web: 'person_outline' },
  other: { ios: 'square.grid.2x2', android: 'category', web: 'category' },
} as const;

const toDateKey = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const fromDateKey = (dateKey: string) => {
  const [year, month, day] = dateKey.split('-').map(Number);
  return new Date(year, month - 1, day);
};

const addDays = (date: Date, amount: number) => {
  const nextDate = new Date(date);
  nextDate.setDate(nextDate.getDate() + amount);
  return nextDate;
};

const getStartOfWeek = (date: Date) => {
  const day = date.getDay() || 7;
  return addDays(new Date(date.getFullYear(), date.getMonth(), date.getDate()), 1 - day);
};

const formatDate = (dateKey: string) => {
  const date = fromDateKey(dateKey);
  return `${date.getDate()} ${monthNames[date.getMonth()]} ${date.getFullYear()}`;
};

const formatShortDate = (dateKey: string) => {
  const date = fromDateKey(dateKey);
  return `${date.getDate()} ${monthNames[date.getMonth()]}`;
};

const getTaskCategoryLabel = (category: TaskCategory) => taskCategories.find((item) => item.key === category)?.label ?? 'Другое';

const getTimeStartMinutes = (time: string) => {
  const match = time.match(/(\d{1,2})\s*:\s*(\d{2})/);
  if (!match) return Number.MAX_SAFE_INTEGER;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  return hours < 24 && minutes < 60 ? hours * 60 + minutes : Number.MAX_SAFE_INTEGER;
};

const normalizeTask = (rawTask: Omit<Partial<Task>, 'status'> & { status?: TaskStatus | 'deferred'; completed?: boolean }, index: number): Task => {
  const category = rawTask.category ?? 'other';
  const { completed, ...preservedFields } = rawTask;
  return {
    ...preservedFields,
    id: rawTask.id ?? `task-${Date.now()}-${index}`,
    title: rawTask.title ?? '',
    description: rawTask.description ?? '',
    date: rawTask.date ?? toDateKey(new Date()),
    time: rawTask.time ?? '09:00 – 10:00',
    icon: rawTask.icon && rawTask.icon in taskIconNames ? rawTask.icon : category,
    category,
    priority: rawTask.priority ?? 'normal',
    status: migrateTaskStatus({ status: rawTask.status, completed }),
    history: Array.isArray(rawTask.history) ? rawTask.history : [],
  };
};

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const circumference = 2 * Math.PI * 34;
const greetingFor = (date: Date) => {
  const hour = date.getHours();
  return hour >= 6 && hour < 12 ? 'Доброе утро' : hour < 18 && hour >= 12 ? 'Добрый день' : hour >= 18 && hour < 23 ? 'Добрый вечер' : 'Доброй ночи';
};

const SWIPE_ACTION_WIDTH = 68;
const SWIPE_ACTION_GAP = 2;
const SWIPE_RIGHT_WIDTH = SWIPE_ACTION_WIDTH * 2 + SWIPE_ACTION_GAP;
const TASK_SWIPE_START_DISTANCE = 8;
const TASK_SWIPE_OPEN_DISTANCE = 30;
const TASK_SWIPE_OPEN_VELOCITY = 0.45;

function SwipeTask({ task, openId, onOpen, onEdit, onDelete, onDefer, onResume, onRestore, onMove, onCancel, onToggle }: {
  task: Task;
  openId: string | null;
  onOpen: (id: string | null) => void;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
  onDefer: (task: Task) => void;
  onResume: (task: Task) => void;
  onRestore: (task: Task) => void;
  onMove: (task: Task) => void;
  onCancel: (task: Task) => void;
  onToggle: (task: Task) => void;
}) {
  const [position] = useState(() => new Animated.Value(0));
  const isClosing = useRef(false);
  const [closing, setClosing] = useState(false);
  const [openDirection, setOpenDirection] = useState<-1 | 0 | 1>(0);
  const completed = task.status === 'completed';
  const leftActionCount = task.status === 'cancelled' ? 1 : task.status === 'completed' ? 2 : 3;
  const leftWidth = SWIPE_ACTION_WIDTH * leftActionCount + SWIPE_ACTION_GAP * (leftActionCount - 1);
  useEffect(() => {
    if (openId !== task.id) {
      Animated.spring(position, { toValue: 0, useNativeDriver: true }).start();
    }
    return () => position.stopAnimation();
  }, [openId, position, task.id]);
  const responder = useMemo(() => {
    const startOffset = openId === task.id
      ? openDirection > 0 ? leftWidth : openDirection < 0 ? -SWIPE_RIGHT_WIDTH : 0
      : 0;
    const nextResponder = PanResponder.create({
      onMoveShouldSetPanResponder: (_, gesture) => (
        !closing &&
        Math.abs(gesture.dx) > TASK_SWIPE_START_DISTANCE &&
        Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.25
      ),
      onPanResponderGrant: () => {
        position.stopAnimation();
        if (openId !== task.id) setOpenDirection(0);
        onOpen(task.id);
      },
      onPanResponderMove: (_, gesture) => position.setValue(Math.max(-SWIPE_RIGHT_WIDTH, Math.min(leftWidth, startOffset + gesture.dx))),
      onPanResponderRelease: (_, gesture) => {
        const x = startOffset + gesture.dx;
        const fastEnough = Math.abs(gesture.vx) > TASK_SWIPE_OPEN_VELOCITY && Math.abs(gesture.vx) > Math.abs(gesture.vy);
        const target = x > TASK_SWIPE_OPEN_DISTANCE || (gesture.vx > TASK_SWIPE_OPEN_VELOCITY && fastEnough)
          ? leftWidth
          : x < -TASK_SWIPE_OPEN_DISTANCE || (gesture.vx < -TASK_SWIPE_OPEN_VELOCITY && fastEnough)
            ? -SWIPE_RIGHT_WIDTH
            : 0;
        setOpenDirection(target > 0 ? 1 : target < 0 ? -1 : 0);
        Animated.spring(position, { toValue: target, useNativeDriver: true }).start();
        if (target) void Haptics.selectionAsync().catch(() => {});
        else onOpen(null);
      },
      onPanResponderTerminate: () => {
        setOpenDirection(0);
        onOpen(null);
        Animated.spring(position, { toValue: 0, useNativeDriver: true }).start();
      },
    });
    return nextResponder;
  }, [closing, leftWidth, onOpen, openDirection, openId, position, task.id]);
  const closeThen = (fn: (task: Task) => void) => {
    if (isClosing.current) return;
    isClosing.current = true;
    setClosing(true);
    Animated.timing(position, { toValue: 0, duration: 180, useNativeDriver: true }).start(({ finished }) => {
      isClosing.current = false;
      setClosing(false);
      if (finished) {
        onOpen(null);
        fn(task);
      }
    });
  };
  const action = (label: string, symbol: { ios: string; android: string; web: string }, color: string, backgroundColor: string, fn: (task: Task) => void) => (
    <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${task.title}`} style={[styles.swipeAction, { backgroundColor }]} onPress={() => closeThen(fn)}>
      <SymbolView name={symbol as typeof taskIconNames.other} tintColor={color} size={19} />
      <Text numberOfLines={2} adjustsFontSizeToFit style={[styles.swipeActionText, { color }]}>{label}</Text>
    </Pressable>
  );
  return (
    <View style={styles.swipeContainer}>
      <View style={styles.swipeLeft}>
        {task.status === 'active' && action('Отложить', { ios: 'clock', android: 'schedule', web: 'schedule' }, '#E4C86A', '#4A4228', onDefer)}
        {task.status === 'postponed' && action('Возобновить', { ios: 'play', android: 'play_arrow', web: 'play_arrow' }, '#E4C86A', '#4A4228', onResume)}
        {task.status === 'cancelled' && action('Восстановить', { ios: 'arrow.uturn.backward', android: 'undo', web: 'undo' }, '#C2C5CC', '#383A40', onRestore)}
        {task.status === 'completed' && action('Вернуть в активные', { ios: 'arrow.uturn.backward', android: 'undo', web: 'undo' }, '#8BE0BE', '#29443A', onToggle)}
        {task.status !== 'cancelled' && action('Перенести', { ios: 'calendar', android: 'calendar_month', web: 'calendar_month' }, '#84B9E0', '#293D50', onMove)}
        {(task.status === 'active' || task.status === 'postponed') && action('Отменить', { ios: 'nosign', android: 'block', web: 'block' }, '#C2C5CC', '#383A40', onCancel)}
      </View>
      <View style={styles.swipeRight}>
        {action('Редактировать', { ios: 'pencil', android: 'edit', web: 'edit' }, '#8BE0BE', '#29443A', onEdit)}
        {action('Удалить', { ios: 'trash', android: 'delete_outline', web: 'delete_outline' }, '#E58B92', '#4A3035', onDelete)}
      </View>
      <Animated.View style={{ transform: [{ translateX: position }] }} {...(responder?.panHandlers ?? {})}>
        <Pressable onPress={() => openId === task.id ? closeThen(onEdit) : onEdit(task)} style={styles.taskCard}>
          <View style={[styles.taskAccent, { backgroundColor: completed ? '#5F756D' : priorityColors[task.priority] }]} />
          <View style={[styles.taskIcon, { backgroundColor: completed ? '#263A35' : `${priorityColors[task.priority]}22` }]}>
            <SymbolView name={taskIconNames[task.icon]} tintColor={completed ? '#7AE5C0' : priorityColors[task.priority]} size={18} />
          </View>
          <View style={styles.taskBody}>
            <Text numberOfLines={1} style={[styles.taskTitle, completed && styles.taskTitleCompleted, completed && { color: '#858F8A' }]}>{task.title}</Text>
            <View style={styles.taskMeta}><Text style={[styles.taskTag, { color: priorityColors[task.priority] }]}>{getTaskCategoryLabel(task.category)}</Text><View style={[styles.priorityDot, { backgroundColor: priorityColors[task.priority] }]} /><Text style={styles.taskTime}>{task.time}</Text></View>
          </View>
          <Pressable disabled={task.status === 'cancelled'} accessibilityRole="checkbox" accessibilityState={{ checked: completed, disabled: task.status === 'cancelled' }} accessibilityLabel={`Выполнено: ${task.title}`} onPress={(event) => { event.stopPropagation(); onToggle(task); }} style={styles.taskCheckboxButton} hitSlop={6}>
            <View style={[styles.taskCheckbox, { backgroundColor: completed ? '#7AE5C0' : 'transparent', borderColor: completed ? '#7AE5C0' : '#9A9CA5' }]}>{completed && <SymbolView name={{ ios: 'checkmark', android: 'check', web: 'check' }} tintColor="#10231E" size={12} />}</View>
          </Pressable>
        </Pressable>
      </Animated.View>
    </View>
  );
}

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const [now, setNow] = useState(() => new Date());
  const todayDate = toDateKey(now);
  const [selectedDate, setSelectedDate] = useState(todayDate);
  const [weekStart, setWeekStart] = useState(() => getStartOfWeek(new Date()));
  const [tasks, setTasks] = useState<Task[]>([]);
  const [isTasksLoaded, setTasksLoaded] = useState(false);
  const [isModalVisible, setModalVisible] = useState(false);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDescription, setTaskDescription] = useState('');
  const [taskDate, setTaskDate] = useState(selectedDate);
  const [taskTime, setTaskTime] = useState('09:00 – 10:00');
  const [taskIcon, setTaskIcon] = useState<TaskIcon>('personal');
  const [taskCategory, setTaskCategory] = useState<TaskCategory>('personal');
  const [taskPriority, setTaskPriority] = useState<TaskPriority>('normal');
  const [titleError, setTitleError] = useState('');
  const [timeError, setTimeError] = useState('');
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [taskFilter, setTaskFilter] = useState<'all' | 'completed' | 'postponed' | 'cancelled'>('all');
  const [formMode, setFormMode] = useState<FormMode>('edit');
  const [initialDraft, setInitialDraft] = useState<TaskDraft | null>(null);
  const [completedExpanded, setCompletedExpanded] = useState(false);
  const [openSwipeId, setOpenSwipeId] = useState<string | null>(null);
  const [isDatePickerVisible, setDatePickerVisible] = useState(false);
  const [datePickerMonth, setDatePickerMonth] = useState(() => new Date());
  const [isIconPickerVisible, setIconPickerVisible] = useState(false);
  const [isKeyboardVisible, setKeyboardVisible] = useState(false);
  const [keyboardProgress] = useState(() => new Animated.Value(0));
  const keyboardAnimation = useRef<Animated.CompositeAnimation | null>(null);
  const [progressAnimation] = useState(() => new Animated.Value(0));
  const [completedAnimation] = useState(() => new Animated.Value(0));
  const [sheetPosition] = useState(() => new Animated.Value(0));
  const [isSheetDismissing, setSheetDismissing] = useState(false);
  const [modalScrollOffset] = useState<Animated.Value & { __getValue: () => number }>(() => new Animated.Value(0) as Animated.Value & { __getValue: () => number });
  const writeQueue = useRef(Promise.resolve());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    const subscription = AppState.addEventListener('change', (state) => { if (state === 'active') setNow(new Date()); });
    return () => { clearInterval(timer); subscription.remove(); };
  }, []);

  useFocusEffect(useCallback(() => () => {
    Keyboard.dismiss();
    setModalVisible(false);
    setDatePickerVisible(false);
    setIconPickerVisible(false);
    setOpenSwipeId(null);
  }, []));

  useEffect(() => {
    let isMounted = true;
    Storage.getItem(TASKS_STORAGE_KEY)
      .then((serializedTasks) => {
        if (!isMounted) return;
        if (!serializedTasks) {
          setTasks([]);
        } else {
          try {
            const parsedTasks = JSON.parse(serializedTasks) as (Omit<Partial<Task>, 'status'> & { status?: TaskStatus | 'deferred'; completed?: boolean })[];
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

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    if (isTasksLoaded) {
      const snapshot = JSON.stringify(tasks);
      writeQueue.current = writeQueue.current.then(() => Storage.setItem(TASKS_STORAGE_KEY, snapshot)).catch(() => {
        Alert.alert('Ошибка сохранения', 'Не удалось сохранить задачи на устройстве.');
      });
    }
  }, [isTasksLoaded, tasks]);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const getKeyboardEasing = (easing: string) => {
      switch (easing) {
        case 'easeIn':
          return Easing.in(Easing.ease);
        case 'easeOut':
          return Easing.out(Easing.ease);
        case 'linear':
          return Easing.linear;
        default:
          return Easing.inOut(Easing.ease);
      }
    };
    const animateKeyboard = (visible: boolean, event: Parameters<Parameters<typeof Keyboard.addListener>[1]>[0]) => {
      setKeyboardVisible(visible);
      keyboardAnimation.current?.stop();
      keyboardAnimation.current = Animated.timing(keyboardProgress, {
        toValue: visible ? 1 : 0,
        duration: event.duration || (visible ? 220 : 180),
        easing: getKeyboardEasing(event.easing),
        useNativeDriver: false,
      });
      keyboardAnimation.current.start(() => {
        keyboardAnimation.current = null;
      });
    };

    const showSubscription = Keyboard.addListener(showEvent, (event) => animateKeyboard(true, event));
    const hideSubscription = Keyboard.addListener(hideEvent, (event) => animateKeyboard(false, event));

    return () => {
      showSubscription.remove();
      hideSubscription.remove();
      keyboardAnimation.current?.stop();
    };
  }, [keyboardProgress]);

  const weekDays = Array.from({ length: 7 }, (_, index) => {
    const date = addDays(weekStart, index);
    const dateKey = toDateKey(date);
    return { label: dayLabels[index], dateKey, date: date.getDate(), hasTasks: tasks.some((task) => task.date === dateKey) };
  });
  const datePickerDays = (() => {
    const firstDay = new Date(datePickerMonth.getFullYear(), datePickerMonth.getMonth(), 1);
    const leadingDays = (firstDay.getDay() || 7) - 1;
    const daysInMonth = new Date(datePickerMonth.getFullYear(), datePickerMonth.getMonth() + 1, 0).getDate();
    return Array.from({ length: Math.ceil((leadingDays + daysInMonth) / 7) * 7 }, (_, index) => {
      const dayNumber = index - leadingDays + 1;
      if (dayNumber < 1 || dayNumber > daysInMonth) return null;
      const date = new Date(datePickerMonth.getFullYear(), datePickerMonth.getMonth(), dayNumber);
      const dateKey = toDateKey(date);
      return { dateKey, dayNumber, hasTasks: tasks.some((task) => task.date === dateKey) };
    });
  })();
  const selectedDateTasks = tasks.filter((task) => task.date === selectedDate);
  const visibleTasks = selectedDateTasks.filter((task) => {
    return task.status === (taskFilter === 'all' ? 'active' : taskFilter);
  }).sort((first, second) => getTimeStartMinutes(first.time) - getTimeStartMinutes(second.time));
  const completedTasks = selectedDateTasks.filter((task) => task.status === 'completed').sort((a, b) => getTimeStartMinutes(a.time) - getTimeStartMinutes(b.time));
  const { completed: completedCount, total: totalCount, percent: progressPercent } = taskProgress(selectedDateTasks);
  const remainingCount = totalCount - completedCount;
  const nextTask = selectedDateTasks
    .filter((task) => task.status === 'active' && getTimeStartMinutes(task.time) < 1440 && (selectedDate > todayDate || (selectedDate === todayDate && getTimeStartMinutes(task.time) >= now.getHours() * 60 + now.getMinutes())))
    .sort((first, second) => getTimeStartMinutes(first.time) - getTimeStartMinutes(second.time))[0];

  useEffect(() => {
    Animated.timing(progressAnimation, {
      toValue: progressPercent,
      duration: 260,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
    return () => progressAnimation.stopAnimation();
  }, [progressAnimation, progressPercent]);

  const changeTask = (taskId: string, action: TaskAction) => {
    const at = new Date().toISOString();
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setTasks((currentTasks) => currentTasks.map((currentTask) => (
      currentTask.id === taskId ? transitionTask(currentTask, action, at) : currentTask
    )));
  };

  const toggleTask = (task: Task) => {
    if (task.status === 'completed' && task.date < toDateKey(new Date())) {
      requestRecovery(task, 'uncomplete');
      return;
    }
    const at = new Date().toISOString();
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setTasks((currentTasks) => currentTasks.map((currentTask) => currentTask.id === task.id
      ? transitionTask(currentTask, { type: currentTask.status === 'completed' ? 'uncomplete' : 'complete' }, at)
      : currentTask));
    void Haptics.selectionAsync().catch(() => {});
  };

  useEffect(() => {
    Animated.timing(completedAnimation, { toValue: completedExpanded ? 1 : 0, duration: 220, useNativeDriver: false }).start();
    return () => completedAnimation.stopAnimation();
  }, [completedAnimation, completedExpanded]);

  const selectDate = (dateKey: string, updateTaskDate = false) => {
    if (updateTaskDate) {
      setTaskDate(dateKey);
    } else {
      setSelectedDate(dateKey);
      setWeekStart(getStartOfWeek(fromDateKey(dateKey)));
    }
    setDatePickerVisible(false);
  };

  const changeWeek = (amount: number) => {
    const nextSelectedDate = toDateKey(addDays(fromDateKey(selectedDate), amount * 7));
    selectDate(nextSelectedDate);
  };

  const openDatePicker = (dateKey = selectedDate, updateTaskDate = false) => {
    Keyboard.dismiss();
    setDatePickerMonth(fromDateKey(dateKey));
    setDatePickerVisible(true);
    if (updateTaskDate) setTaskDate(dateKey);
  };

  const openCreateTask = () => {
    sheetPosition.setValue(0);
    setSheetDismissing(false);
    const draft: TaskDraft = { title: '', description: '', date: selectedDate, time: '09:00 – 10:00', icon: 'personal', category: 'personal', priority: 'normal' };
    setInitialDraft(draft);
    setFormMode('edit');
    setEditingTaskId(null);
    setTaskTitle('');
    setTaskDescription('');
    setTaskDate(selectedDate);
    setTaskTime('09:00 – 10:00');
    setTaskIcon('personal');
    setTaskCategory('personal');
    setTaskPriority('normal');
    setTitleError('');
    setTimeError('');
    setModalVisible(true);
  };

  const closeCreateTask = useCallback(() => {
    Keyboard.dismiss();
    sheetPosition.stopAnimation();
    setSheetDismissing(false);
    setModalVisible(false);
    setIconPickerVisible(false);
    setDatePickerVisible(false);
    setTitleError('');
    setTimeError('');
    setEditingTaskId(null);
  }, [sheetPosition]);

  const openEditTask = (task: Task, mode: FormMode = 'edit') => {
    sheetPosition.setValue(0);
    setSheetDismissing(false);
    setInitialDraft({ title: task.title, description: task.description, date: task.date, time: task.time, icon: task.icon, category: task.category, priority: task.priority });
    setFormMode(mode);
    setEditingTaskId(task.id);
    setTaskTitle(task.title);
    setTaskDescription(task.description);
    setTaskDate(task.date);
    setTaskTime(task.time);
    setTaskIcon(task.icon);
    setTaskCategory(task.category);
    setTaskPriority(task.priority);
    setTitleError('');
    setTimeError('');
    setModalVisible(true);
  };

  const confirmDeleteTask = (task: Task) => {
    Alert.alert(
      'Удалить задачу?',
      `«${task.title}» будет удалена из списка.`,
      [
        { text: 'Отмена', style: 'cancel' },
        {
          text: 'Удалить',
          style: 'destructive',
          onPress: () => {
            LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
            setTasks((currentTasks) => currentTasks.filter((currentTask) => currentTask.id !== task.id));
          },
        },
      ],
    );
  };

  const confirmCancelTask = (task: Task) => {
    if (task.status === 'cancelled') return;
    Alert.alert('Отменить задачу?', `«${task.title}» останется в списке отменённых задач.`, [
      { text: 'Назад', style: 'cancel' },
      {
        text: 'Отменить задачу',
        style: 'destructive',
        onPress: () => {
          changeTask(task.id, { type: 'cancel' });
        },
      },
    ]);
  };

  const requestRecovery = (task: Task, mode: 'restore' | 'resume' | 'uncomplete') => {
    const action = { type: mode } as const;
    const chooseDate = () => {
      openEditTask(task, mode);
      openDatePicker(task.date, true);
    };
    if (task.date < toDateKey(new Date()) || mode === 'restore') {
      Alert.alert('Вернуть задачу?', 'Задача станет активной. Можно сохранить исходную дату или выбрать новую.', [
        { text: 'Назад', style: 'cancel' },
        { text: 'Исходная дата', onPress: () => changeTask(task.id, action) },
        { text: 'Выбрать дату', onPress: chooseDate },
      ]);
    } else {
      changeTask(task.id, action);
    }
  };

  const requestMove = (task: Task) => {
    const open = () => { openEditTask(task, 'move'); openDatePicker(task.date, true); };
    if (task.status === 'completed') {
      Alert.alert('Перенести выполненную задачу?', 'После переноса задача снова станет активной.', [
        { text: 'Назад', style: 'cancel' },
        { text: 'Перенести', onPress: open },
      ]);
    } else open();
  };

  const requestFormRecovery = (mode: 'restore' | 'resume' | 'uncomplete') => {
    const chooseDate = () => { setFormMode(mode); openDatePicker(taskDate, true); };
    if (taskDate < toDateKey(new Date()) || mode === 'restore') {
      Alert.alert('Вернуть задачу?', 'После сохранения задача станет активной. Можно сохранить исходную дату или выбрать новую.', [
        { text: 'Назад', style: 'cancel' },
        { text: 'Исходная дата', onPress: () => setFormMode(mode) },
        { text: 'Выбрать дату', onPress: chooseDate },
      ]);
    } else setFormMode(mode);
  };

  const createTask = useCallback((moveConfirmed = false) => {
    const title = taskTitle.trim();
    if (!title) {
      setTitleError('Введите название задачи');
      return;
    }
    const time = taskTime.trim() || '09:00 – 10:00';
    if (!/^(?:[01]?\d|2[0-3]):[0-5]\d(?:\s*[-–—]\s*(?:[01]?\d|2[0-3]):[0-5]\d)?$/.test(time)) {
      setTimeError('Введите время в формате ЧЧ:ММ или ЧЧ:ММ – ЧЧ:ММ');
      return;
    }

    const editedTask = tasks.find((task) => task.id === editingTaskId);
    const scheduleChanged = !!editedTask && (editedTask.date !== taskDate || editedTask.time !== time);
    const commit = () => {
      const at = new Date().toISOString();
      const newTaskId = `task-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      if (editingTaskId) {
        setTasks((currentTasks) => currentTasks.map((task) => {
          if (task.id !== editingTaskId) return task;
          let updated = task;
          if (formMode === 'restore' || formMode === 'resume' || formMode === 'uncomplete') {
            updated = transitionTask(updated, { type: formMode }, at);
          }
          if (task.date !== taskDate || task.time !== time) {
            const isMove = formMode === 'move' || (formMode === 'edit' && task.status === 'completed');
            updated = transitionTask(updated, { type: isMove ? 'move' : 'edit-schedule', date: taskDate, time }, at);
          }
          return { ...updated, title, description: taskDescription.trim(), icon: taskIcon, category: taskCategory, priority: taskPriority };
        }));
      } else {
        setTasks((currentTasks) => [
          ...currentTasks,
          {
            id: newTaskId,
            title, description: taskDescription.trim(), date: taskDate, time,
            icon: taskIcon, category: taskCategory, priority: taskPriority,
            status: 'active', history: [],
          },
        ]);
      }
      closeCreateTask();
    };

    if (!moveConfirmed && formMode === 'edit' && editedTask?.status === 'completed' && scheduleChanged) {
      Alert.alert('Перенести выполненную задачу?', 'После переноса задача снова станет активной.', [
        { text: 'Назад', style: 'cancel' },
        { text: 'Перенести', onPress: commit },
      ]);
      return;
    }
    commit();
  }, [closeCreateTask, editingTaskId, formMode, taskCategory, taskDate, taskDescription, taskIcon, taskPriority, taskTime, taskTitle, tasks]);

  const hasUnsavedChanges = !!initialDraft && (
    taskTitle !== initialDraft.title || taskDescription !== initialDraft.description ||
    taskDate !== initialDraft.date || taskTime !== initialDraft.time ||
    taskIcon !== initialDraft.icon || taskCategory !== initialDraft.category ||
    taskPriority !== initialDraft.priority ||
    formMode === 'restore' || formMode === 'resume' || formMode === 'uncomplete'
  );

  const requestCloseTask = useCallback(() => {
    if (!hasUnsavedChanges) {
      closeCreateTask();
      return;
    }
    const editedTask = tasks.find((task) => task.id === editingTaskId);
    const completedMove = formMode === 'edit' && editedTask?.status === 'completed' && (editedTask.date !== taskDate || editedTask.time !== taskTime.trim());
    Alert.alert('Сохранить изменения?', completedMove
      ? 'Изменения не сохранены. Перенос выполненной задачи вернёт её в активные.'
      : 'Изменения задачи ещё не сохранены.', [
      { text: 'Продолжить', style: 'cancel' },
      { text: 'Не сохранять', style: 'destructive', onPress: closeCreateTask },
      { text: 'Сохранить', onPress: () => createTask(completedMove) },
    ]);
  }, [closeCreateTask, createTask, editingTaskId, formMode, hasUnsavedChanges, taskDate, taskTime, tasks]);

  const sheetResponder = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, gesture) => (
      !isSheetDismissing &&
      modalScrollOffset.__getValue() <= 0 &&
      gesture.dy > 6 &&
      gesture.dy > Math.abs(gesture.dx) * 1.15
    ),
    onPanResponderGrant: () => {
      sheetPosition.stopAnimation();
      Keyboard.dismiss();
    },
    onPanResponderTerminationRequest: () => false,
    onPanResponderMove: (_, gesture) => sheetPosition.setValue(Math.max(0, gesture.dy)),
    onPanResponderRelease: (_, gesture) => settleSheetDismiss(gesture.dy, gesture.vy, hasUnsavedChanges, {
      animateBack: (after) => Animated.spring(sheetPosition, { toValue: 0, useNativeDriver: true }).start(({ finished }) => {
        if (finished) after?.();
      }),
      animateOut: (after) => {
        setSheetDismissing(true);
        Animated.timing(sheetPosition, { toValue: windowHeight, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(({ finished }) => {
          if (finished) after();
          else setSheetDismissing(false);
        });
      },
      close: closeCreateTask,
      confirm: requestCloseTask,
    }),
    onPanResponderTerminate: () => Animated.spring(sheetPosition, { toValue: 0, useNativeDriver: true }).start(),
  }), [closeCreateTask, hasUnsavedChanges, isSheetDismissing, modalScrollOffset, requestCloseTask, sheetPosition, windowHeight]);

  const renderTask = (task: Task) => (
    <SwipeTask
      key={task.id}
      task={task}
      openId={openSwipeId}
      onOpen={setOpenSwipeId}
      onEdit={openEditTask}
      onDelete={confirmDeleteTask}
      onCancel={confirmCancelTask}
      onToggle={toggleTask}
      onDefer={(item) => changeTask(item.id, { type: 'postpone' })}
      onResume={(item) => requestRecovery(item, 'resume')}
      onRestore={(item) => requestRecovery(item, 'restore')}
      onMove={requestMove}
    />
  );

  return (
    <View
      style={[
        styles.container,
        {
          paddingTop: insets.top,
          paddingBottom: (Platform.OS === 'android' ? 0 : insets.bottom) + 8,
        },
      ]}
    >
      <View style={styles.content}>
        <View style={styles.header}>
          <View>
            <Text style={styles.title}>{greetingFor(now)}</Text>
            <Text style={styles.subtitle}>{selectedDate === todayDate ? 'Сегодня' : formatDate(selectedDate)}</Text>
          </View>
          <Pressable style={styles.headerButton} onPress={() => openDatePicker()}>
            <SymbolView name={{ ios: 'calendar', android: 'calendar_month', web: 'calendar_month' }} tintColor="#B9BBC2" size={20} />
          </Pressable>
        </View>

        <View style={styles.weekNavigation}>
          <Pressable style={styles.weekButton} onPress={() => changeWeek(-1)} hitSlop={4}>
            <SymbolView name={{ ios: 'chevron.left', android: 'chevron_left', web: 'chevron_left' }} tintColor="#A6A7AE" size={16} />
          </Pressable>
          <View style={styles.weekCard}>
          {weekDays.map((day) => (
            <Pressable
              key={day.dateKey}
              onPress={() => selectDate(day.dateKey)}
              style={[styles.day, day.dateKey === selectedDate && styles.selectedDay]}
            >
              <Text style={[styles.dayLabel, day.dateKey === selectedDate && styles.selectedDayText]}>{day.label}</Text>
              <Text style={[styles.dayDate, day.dateKey === selectedDate && styles.selectedDayText]}>{day.date}</Text>
              <View style={[styles.dayDot, day.dateKey === selectedDate && styles.selectedDayDot, !day.hasTasks && styles.emptyDayDot]} />
            </Pressable>
          ))}
          </View>
          <Pressable style={styles.weekButton} onPress={() => changeWeek(1)} hitSlop={4}>
            <SymbolView name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }} tintColor="#A6A7AE" size={16} />
          </Pressable>
        </View>

        <View style={styles.infoRow}>
          <View style={[styles.infoCard, styles.progressCard]}>
            <View style={styles.progressRing}>
              <Svg width={76} height={76} style={StyleSheet.absoluteFill}>
                <Circle cx={38} cy={38} r={34} stroke="#31403B" strokeWidth={8} fill="none" />
                <AnimatedCircle cx={38} cy={38} r={34} stroke="#8FB9A8" strokeWidth={8} fill="none"
                  strokeDasharray={`${circumference} ${circumference}`}
                  strokeDashoffset={progressAnimation.interpolate({ inputRange: [0, 100], outputRange: [circumference, 0], extrapolate: 'clamp' })}
                  rotation={-90} origin="38, 38" />
              </Svg>
              <Text style={styles.progressLabel}>{progressPercent}%</Text>
            </View>
            <View>
              <Text style={styles.infoValue}>{completedCount} из {totalCount}</Text>
              <Text style={styles.infoCaption}>задач</Text>
            </View>
          </View>
          <Pressable disabled={!nextTask} onPress={() => nextTask && openEditTask(nextTask)} style={[styles.infoCard, styles.meetingCard]}>
            <View style={styles.meetingHeader}>
              <SymbolView
                name={nextTask ? taskIconNames[nextTask.icon] : { ios: 'calendar', android: 'calendar_month', web: 'calendar_month' }}
                tintColor="#6AD6B2"
                size={19}
              />
              {nextTask && <View style={[styles.priorityDot, { backgroundColor: priorityColors[nextTask.priority] }]} />}
            </View>
            <Text style={styles.meetingTitle} numberOfLines={1}>{nextTask ? nextTask.title : 'Нет задач'}</Text>
            <Text style={styles.infoCaption}>{nextTask ? getTaskCategoryLabel(nextTask.category) : 'Нет предстоящих задач'}</Text>
            <Text style={styles.meetingTime}>{nextTask?.time ?? '—'}</Text>
          </Pressable>
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>{selectedDate === todayDate ? 'Задачи на сегодня' : `Задачи на ${formatShortDate(selectedDate)}`}</Text>
          <Text style={styles.sectionCount}>{remainingCount} осталось</Text>
        </View>
        <View style={styles.filterRow}>
          {([['all', 'Все'], ['completed', 'Выполненные'], ['postponed', 'Отложенные'], ['cancelled', 'Отменённые']] as const).map(([key, label]) => (
            <Pressable key={key} onPress={() => { setTaskFilter(key); setOpenSwipeId(null); }} style={[styles.filter, taskFilter === key && styles.activeFilter]}><Text numberOfLines={1} adjustsFontSizeToFit style={taskFilter === key ? styles.activeFilterText : styles.filterText}>{label}</Text></Pressable>
          ))}
        </View>

        <View style={styles.taskArea}>
          <ScrollView
            style={styles.taskList}
            contentContainerStyle={[styles.taskListContent, visibleTasks.length === 0 && styles.emptyTaskListContent]}
            showsVerticalScrollIndicator={false}
            bounces={false}
            alwaysBounceVertical={false}
            overScrollMode="never"
            contentInsetAdjustmentBehavior="never"
            onTouchStart={() => { if (openSwipeId) setOpenSwipeId(null); }}
          >
            {visibleTasks.map(renderTask)}
            {visibleTasks.length === 0 && <View style={styles.emptyTasksContainer}><Text style={styles.emptyTasks}>Нет задач в этом разделе</Text></View>}
            {taskFilter === 'all' && (
              <Animated.View style={{ height: completedAnimation.interpolate({ inputRange: [0, 1], outputRange: [0, completedTasks.length * 64] }), overflow: 'hidden' }}>
                {completedTasks.map(renderTask)}
              </Animated.View>
            )}
          </ScrollView>
          {taskFilter === 'all' && (
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: completedExpanded }} style={styles.completedRow} onPress={() => setCompletedExpanded((value) => !value)}>
              <View style={styles.completedIcon}><Text style={styles.completedIconText}>✓</Text></View>
              <Text style={styles.completedText}>Выполнено · {completedCount}</Text>
              <Animated.Text style={[styles.chevron, { transform: [{ rotate: completedAnimation.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] }) }] }]}>⌄</Animated.Text>
            </Pressable>
          )}
        </View>

        <Pressable disabled={!isTasksLoaded} style={styles.addButton} onPress={openCreateTask}>
          <Text style={styles.addIcon}>＋</Text>
          <Text style={styles.addButtonText}>Добавить задачу</Text>
        </Pressable>
      </View>

      <Modal visible={isModalVisible || isDatePickerVisible || isIconPickerVisible} transparent animationType="fade" onRequestClose={() => {
        if (isIconPickerVisible) setIconPickerVisible(false);
        else if (isDatePickerVisible) setDatePickerVisible(false);
        else requestCloseTask();
      }}>
        <View style={{ flex: 1 }}>
        {isModalVisible && <KeyboardAvoidingView
          style={styles.modalRoot}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          keyboardVerticalOffset={0}
        >
          <Pressable style={styles.modalBackdrop} onPress={requestCloseTask} />
          <View pointerEvents="box-none" style={[styles.modalLimit, { paddingTop: insets.top }]}>
          <Animated.View pointerEvents={isSheetDismissing ? 'none' : 'auto'} style={[styles.modalSheet, { transform: [{ translateY: sheetPosition }] }]}>
          <Animated.View
            {...sheetResponder.panHandlers}
            style={[styles.modalCard, {
              paddingBottom: keyboardProgress.interpolate({
                inputRange: [0, 1],
                outputRange: [insets.bottom + 16, 14],
              }),
            }]}
          >
            <View collapsable={false}>
            <View style={styles.modalDragHandle}>
              <View style={styles.modalHandle} />
            </View>

            <Animated.View
              style={[
                styles.modalHeader,
                { marginBottom: keyboardProgress.interpolate({ inputRange: [0, 1], outputRange: [16, 8] }) },
              ]}
            >
              <Animated.View
                style={{
                  height: keyboardProgress.interpolate({ inputRange: [0, 1], outputRange: [54, 0] }),
                  opacity: keyboardProgress.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
                  transform: [{ translateY: keyboardProgress.interpolate({ inputRange: [0, 1], outputRange: [0, -10] }) }],
                  overflow: 'hidden',
                }}
              >
                <View style={styles.modalCheck}>
                  <SymbolView
                    name={{ ios: 'checkmark', android: 'check', web: 'check' }}
                    tintColor="#10231E"
                    size={24}
                  />
                </View>
              </Animated.View>
              <Text style={styles.modalTitle}>{editingTaskId ? 'Редактирование задачи' : 'Новая задача'}</Text>
              <Animated.Text
                style={[
                  styles.modalSubtitle,
                  {
                    height: keyboardProgress.interpolate({ inputRange: [0, 1], outputRange: [17, 0] }),
                    marginTop: keyboardProgress.interpolate({ inputRange: [0, 1], outputRange: [4, 0] }),
                    opacity: keyboardProgress.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
                    transform: [{ translateY: keyboardProgress.interpolate({ inputRange: [0, 1], outputRange: [0, -6] }) }],
                    overflow: 'hidden',
                  },
                ]}
              >
                Запланируйте дело и добавьте детали
              </Animated.Text>
            </Animated.View>
            </View>

            <ScrollView
              style={styles.modalFieldsScroll}
              contentContainerStyle={styles.modalFieldsContent}
              onScroll={Animated.event(
                [{ nativeEvent: { contentOffset: { y: modalScrollOffset } } }],
                { useNativeDriver: false },
              )}
              scrollEventThrottle={16}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              bounces={false}
              alwaysBounceVertical={false}
              overScrollMode="never"
            >
              <View style={[styles.fieldCard, titleError && styles.fieldCardError]}>
                <View style={styles.fieldIcon}>
                  <SymbolView name={{ ios: 'list.bullet', android: 'checklist', web: 'checklist' }} tintColor="#7AE5C0" size={19} />
                </View>
                <View style={styles.fieldBody}>
                  <Text style={styles.fieldLabel}>Название задачи</Text>
                  <TextInput
                    value={taskTitle}
                    onChangeText={(value) => {
                      setTaskTitle(value);
                      if (titleError) setTitleError('');
                    }}
                    placeholder="Например, подготовить отчёт"
                    placeholderTextColor="#9A9CA5"
                    style={styles.input}
                    autoFocus={false}
                    returnKeyType="next"
                  />
                </View>
              </View>
              {!!titleError && <Text style={styles.errorText}>{titleError}</Text>}

              <View style={styles.fieldCard}>
                <View style={styles.fieldIcon}>
                  <SymbolView name={{ ios: 'text.alignleft', android: 'notes', web: 'notes' }} tintColor="#7AE5C0" size={19} />
                </View>
                <View style={styles.fieldBody}>
                  <Text style={styles.fieldLabel}>Описание</Text>
                  <TextInput
                    value={taskDescription}
                    onChangeText={setTaskDescription}
                    placeholder="Добавьте детали (необязательно)"
                    placeholderTextColor="#9A9CA5"
                    style={[styles.input, styles.descriptionInput]}
                    multiline
                  />
                </View>
              </View>

              <Pressable style={styles.fieldCard} onPress={() => { Keyboard.dismiss(); setIconPickerVisible(true); }}>
                <View style={styles.fieldIcon}>
                  <SymbolView name={taskIconNames[taskIcon]} tintColor="#7AE5C0" size={19} />
                </View>
                <View style={styles.fieldBody}>
                  <Text style={styles.fieldLabel}>Категория и иконка</Text>
                  <Text style={styles.fieldValue}>{getTaskCategoryLabel(taskCategory)}</Text>
                </View>
                <SymbolView name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }} tintColor="#A6A7AE" size={16} />
              </Pressable>

              <Pressable style={styles.fieldCard} onPress={() => openDatePicker(taskDate, true)}>
                <View style={styles.fieldIcon}>
                  <SymbolView name={{ ios: 'calendar', android: 'calendar_month', web: 'calendar_month' }} tintColor="#7AE5C0" size={19} />
                </View>
                <View style={styles.fieldBody}>
                  <Text style={styles.fieldLabel}>Дата</Text>
                  <Text style={styles.fieldValue}>{formatDate(taskDate)}</Text>
                </View>
                <SymbolView name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }} tintColor="#A6A7AE" size={16} />
              </Pressable>

              <View style={styles.fieldCard}>
                <View style={styles.fieldIcon}>
                  <SymbolView name={{ ios: 'clock', android: 'schedule', web: 'schedule' }} tintColor="#7AE5C0" size={19} />
                </View>
                <View style={styles.fieldBody}>
                  <Text style={styles.fieldLabel}>Время</Text>
                  <TextInput
                    value={taskTime}
                    onChangeText={(value) => { setTaskTime(value); setTimeError(''); }}
                    placeholder="09:00 – 10:00"
                    placeholderTextColor="#9A9CA5"
                    style={styles.input}
                  />
                </View>
              </View>
              {!!timeError && <Text style={styles.errorText}>{timeError}</Text>}

              <View style={styles.priorityField}>
                <Text style={styles.fieldLabel}>Приоритет</Text>
                <View style={styles.priorityOptions}>
                  {(Object.keys(priorityLabels) as TaskPriority[]).map((priority) => (
                    <Pressable
                      key={priority}
                      onPress={() => setTaskPriority(priority)}
                      style={[styles.priorityOption, taskPriority === priority && { backgroundColor: `${priorityColors[priority]}22`, borderColor: priorityColors[priority] }]}
                    >
                      <View style={[styles.priorityDot, { backgroundColor: priorityColors[priority] }]} />
                      <Text style={[styles.priorityOptionText, taskPriority === priority && { color: priorityColors[priority] }]}>{priorityLabels[priority]}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
              {editingTaskId && (() => {
                const edited = tasks.find((task) => task.id === editingTaskId);
                if (!edited) return null;
                const pending = formMode === 'restore' || formMode === 'resume' || formMode === 'uncomplete';
                const labels: Record<TaskStatus, string> = { active: 'Активная', postponed: 'Отложена', completed: 'Выполнена', cancelled: 'Отменена' };
                const mode = edited.status === 'cancelled' ? 'restore' : edited.status === 'postponed' ? 'resume' : edited.status === 'completed' ? 'uncomplete' : null;
                return <View style={styles.priorityField}>
                  <Text style={styles.fieldLabel}>Статус</Text>
                  <View style={styles.statusRow}>
                    <Text style={styles.fieldValue}>{pending ? 'Будет активной после сохранения' : labels[edited.status]}</Text>
                    {mode && formMode !== 'move' && <Pressable onPress={() => pending ? setFormMode('edit') : requestFormRecovery(mode)}>
                      <Text style={styles.cancelButtonText}>{pending ? 'Отменить' : 'Вернуть'}</Text>
                    </Pressable>}
                  </View>
                </View>;
              })()}
            </ScrollView>

            <View style={styles.modalActions}>
              <Pressable style={styles.createButton} onPress={() => createTask()}>
                <Text style={styles.createButtonText}>{editingTaskId ? 'Сохранить изменения' : 'Создать задачу'}</Text>
              </Pressable>
              <Animated.View
                pointerEvents={isKeyboardVisible ? 'none' : 'auto'}
                style={{
                  height: keyboardProgress.interpolate({ inputRange: [0, 1], outputRange: [30, 0] }),
                  opacity: keyboardProgress.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
                  overflow: 'hidden',
                }}
              >
                <Pressable style={styles.cancelButton} onPress={requestCloseTask}>
                  <Text style={styles.cancelButtonText}>Отмена</Text>
                </Pressable>
              </Animated.View>
            </View>
          </Animated.View>
          </Animated.View>
          </View>
        </KeyboardAvoidingView>}

      {isDatePickerVisible && <View style={styles.pickerRoot}>
          <Pressable style={styles.modalBackdrop} onPress={() => setDatePickerVisible(false)} />
          <View style={[styles.pickerCard, { paddingBottom: insets.bottom + 16 }]}>
            <View style={styles.modalHandle} />
            <View style={styles.pickerHeader}>
              <Pressable style={styles.pickerArrow} onPress={() => setDatePickerMonth(new Date(datePickerMonth.getFullYear(), datePickerMonth.getMonth() - 1, 1))}>
                <SymbolView name={{ ios: 'chevron.left', android: 'chevron_left', web: 'chevron_left' }} tintColor="#A6A7AE" size={18} />
              </Pressable>
              <Text style={styles.pickerTitle}>{monthNamesNominative[datePickerMonth.getMonth()]} {datePickerMonth.getFullYear()}</Text>
              <Pressable style={styles.pickerArrow} onPress={() => setDatePickerMonth(new Date(datePickerMonth.getFullYear(), datePickerMonth.getMonth() + 1, 1))}>
                <SymbolView name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }} tintColor="#A6A7AE" size={18} />
              </Pressable>
            </View>
            <View style={styles.calendarWeekLabels}>
              {dayLabels.map((label) => <Text key={label} style={styles.calendarWeekLabel}>{label}</Text>)}
            </View>
            <View style={styles.calendarGrid}>
              {datePickerDays.map((day, index) => day ? (
                <Pressable
                  key={day.dateKey}
                  onPress={() => selectDate(day.dateKey, isModalVisible)}
                  style={[styles.calendarDay, day.dateKey === (isModalVisible ? taskDate : selectedDate) && styles.selectedCalendarDay]}
                >
                  <Text style={[styles.calendarDayText, day.dateKey === (isModalVisible ? taskDate : selectedDate) && styles.selectedCalendarDayText]}>{day.dayNumber}</Text>
                  {day.hasTasks && <View style={[styles.calendarTaskDot, day.dateKey === (isModalVisible ? taskDate : selectedDate) && styles.selectedCalendarTaskDot]} />}
                </Pressable>
              ) : <View key={`empty-${index}`} style={styles.calendarDay} />)}
            </View>
            <Pressable style={styles.todayButton} onPress={() => selectDate(todayDate, isModalVisible)}>
              <Text style={styles.todayButtonText}>Сегодня</Text>
            </Pressable>
          </View>
        </View>}

      {isIconPickerVisible && <View style={styles.pickerRoot}>
          <Pressable style={styles.modalBackdrop} onPress={() => setIconPickerVisible(false)} />
          <View style={[styles.pickerCard, styles.iconPickerCard, { paddingBottom: insets.bottom + 16 }]}>
            <View style={styles.modalHandle} />
            <Text style={styles.pickerTitle}>Категория задачи</Text>
            <ScrollView showsVerticalScrollIndicator={false} bounces={false}>
            <View style={styles.iconPickerGrid}>
              {taskCategories.map((category) => (
                <Pressable
                  key={category.key}
                  onPress={() => {
                    setTaskCategory(category.key);
                    setTaskIcon(category.key);
                    setIconPickerVisible(false);
                  }}
                  style={[styles.iconPickerItem, taskCategory === category.key && styles.selectedIconPickerItem]}
                >
                  <SymbolView name={taskIconNames[category.key]} tintColor={taskCategory === category.key ? '#7AE5C0' : '#A6A7AE'} size={21} />
                  <Text style={[styles.iconPickerLabel, taskCategory === category.key && styles.selectedIconPickerLabel]}>{category.label}</Text>
                </Pressable>
              ))}
            </View>
            </ScrollView>
          </View>
        </View>}
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000000' },
  content: { flex: 1, minHeight: 0, paddingHorizontal: 16, gap: 8 },
  header: { minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { color: '#F5F5F5', fontSize: 28, fontWeight: '700' },
  subtitle: { marginTop: 3, color: '#85858D', fontSize: 13 },
  headerButton: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: '#1A1B20' },
  weekNavigation: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  weekButton: { width: 24, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#1A1B20' },
  weekCard: { flex: 1, height: 68, paddingHorizontal: 4, borderRadius: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#1A1B20' },
  day: { flex: 1, height: 58, borderRadius: 14, alignItems: 'center', justifyContent: 'center', gap: 2 },
  selectedDay: { backgroundColor: '#7AE5C0' },
  dayLabel: { color: '#85858D', fontSize: 11 },
  dayDate: { color: '#D5D5DA', fontSize: 13, fontWeight: '600' },
  selectedDayText: { color: '#10231E' },
  dayDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: '#6AD6B2' },
  emptyDayDot: { opacity: 0 },
  selectedDayDot: { backgroundColor: '#10231E' },
  infoRow: { flexDirection: 'row', gap: 8 },
  infoCard: { height: 104, borderRadius: 16, backgroundColor: '#1A1B20' },
  progressCard: { flex: 1, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
  meetingCard: { flex: 1.15, padding: 12 },
  progressRing: { width: 76, height: 76, alignItems: 'center', justifyContent: 'center' },
  progressRingBase: { position: 'absolute', width: 76, height: 76, borderRadius: 38, borderWidth: 8, borderColor: '#31403B' },
  progressRingProgressClip: { position: 'absolute', right: 0, width: 38, height: 76, overflow: 'hidden' },
  progressRingProgressLeftClip: { position: 'absolute', left: 0, width: 0, height: 76, overflow: 'hidden' },
  progressRingProgress: { position: 'absolute', left: -38, width: 76, height: 76, borderRadius: 38, borderWidth: 8, borderColor: '#8FB9A8' },
  progressRingProgressLeft: { left: 0 },
  progressLabel: { color: '#F5F5F5', fontSize: 16, fontWeight: '600' },
  infoValue: { color: '#F5F5F5', fontSize: 15, fontWeight: '600' },
  infoCaption: { marginTop: 3, color: '#85858D', fontSize: 11 },
  meetingHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  priorityDot: { width: 6, height: 6, borderRadius: 3 },
  meetingTitle: { marginTop: -1, color: '#6AD6B2', fontSize: 15, fontWeight: '600' },
  meetingTime: { marginTop: 4, color: '#85858D', fontSize: 11 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { color: '#F5F5F5', fontSize: 20, fontWeight: '700' },
  sectionCount: { color: '#85858D', fontSize: 12 },
  filterRow: { flexDirection: 'row', gap: 8 },
  filter: { flex: 1, paddingHorizontal: 3, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: '#1A1B20' },
  activeFilter: { backgroundColor: '#7AE5C0' },
  filterText: { color: '#A6A7AE', fontSize: 11 },
  activeFilterText: { color: '#10231E', fontSize: 11, fontWeight: '600' },
  taskArea: { flex: 1, minHeight: 0 },
  taskList: { flex: 1, minHeight: 0 },
  taskListContent: { gap: 6 },
  emptyTaskListContent: { flexGrow: 1 },
  swipeContainer: { overflow: 'hidden', borderRadius: 12, marginBottom: 6 },
  swipeLeft: { position: 'absolute', left: 0, top: 0, bottom: 0, flexDirection: 'row', gap: SWIPE_ACTION_GAP },
  swipeRight: { position: 'absolute', right: 0, top: 0, bottom: 0, flexDirection: 'row', gap: SWIPE_ACTION_GAP },
  swipeAction: { width: SWIPE_ACTION_WIDTH, borderRadius: 10, alignItems: 'center', justifyContent: 'center', gap: 3, paddingHorizontal: 2 },
  swipeActionText: { color: '#D5D5DA', fontSize: 9, textAlign: 'center' },
  taskCard: { minHeight: 58, borderRadius: 12, flexDirection: 'row', alignItems: 'center', overflow: 'hidden', backgroundColor: '#1A1B20' },
  taskAccent: { width: 4, alignSelf: 'stretch' },
  taskIcon: { width: 38, height: 38, marginLeft: 8, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  taskIconText: { fontSize: 18 },
  taskBody: { flex: 1, marginLeft: 10 },
  taskTitle: { color: '#D5D5DA', fontSize: 13, fontWeight: '600' },
  taskTitleCompleted: { textDecorationLine: 'line-through' },
  taskMeta: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 },
  taskTag: { fontSize: 10 },
  taskTime: { color: '#85858D', fontSize: 10 },
  taskCheckboxButton: { width: 28, height: 36, marginRight: 2, alignItems: 'center', justifyContent: 'center' },
  taskCheckbox: { width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  taskMenuButton: { width: 28, height: 36, marginRight: 6, alignItems: 'center', justifyContent: 'center' },
  completedRow: { height: 42, paddingHorizontal: 12, borderRadius: 12, flexDirection: 'row', alignItems: 'center', backgroundColor: '#1A1B20' },
  completedIcon: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: '#2D846D' },
  completedIconText: { color: '#BFF6E3', fontSize: 14, fontWeight: '700' },
  completedText: { marginLeft: 9, color: '#C7C8CD', fontSize: 12 },
  chevron: { marginLeft: 'auto', color: '#A6A7AE', fontSize: 20 },
  addButton: { height: 52, borderRadius: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#7AE5C0' },
  addIcon: { color: '#10231E', fontSize: 24, lineHeight: 24 },
  addButtonText: { color: '#10231E', fontSize: 15, fontWeight: '700' },
  emptyTasksContainer: { flex: 1, minHeight: 120, alignItems: 'center', justifyContent: 'center' },
  emptyTasks: { paddingVertical: 20, color: '#85858D', textAlign: 'center', fontSize: 13 },
  modalRoot: { flex: 1, justifyContent: 'flex-end' },
  modalLimit: { flex: 1, minHeight: 0, justifyContent: 'flex-end' },
  modalBackdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(0, 0, 0, 0.7)' },
  modalSheet: { maxHeight: '100%', flexShrink: 1 },
  modalCard: { maxHeight: '100%', flexShrink: 1, paddingHorizontal: 18, paddingTop: 10, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: '#1A1B20' },
  modalHandle: { width: 38, height: 4, marginBottom: 10, borderRadius: 2, alignSelf: 'center', backgroundColor: '#777A83' },
  modalDragHandle: { height: 24, alignSelf: 'stretch', justifyContent: 'flex-start', paddingTop: 4 },
  modalHeader: { alignItems: 'center', marginBottom: 16 },
  modalCheck: { width: 44, height: 44, marginBottom: 10, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: '#7AE5C0' },
  modalTitle: { color: '#F5F5F5', fontSize: 21, fontWeight: '700' },
  modalSubtitle: { marginTop: 4, color: '#A6A7AE', fontSize: 11 },
  modalFieldsScroll: { flexGrow: 1, flexShrink: 1, minHeight: 0 },
  modalFieldsContent: { paddingBottom: 2 },
  fieldCard: { minHeight: 62, marginBottom: 8, paddingHorizontal: 12, borderRadius: 14, flexDirection: 'row', alignItems: 'center', backgroundColor: '#101114' },
  fieldCardError: { backgroundColor: '#241A1E' },
  fieldIcon: { width: 30, height: 24, alignItems: 'center', justifyContent: 'center' },
  fieldBody: { flex: 1, marginLeft: 10 },
  fieldLabel: { marginBottom: 2, color: '#C7C8CD', fontSize: 11, fontWeight: '600' },
  fieldValue: { color: '#F5F5F5', fontSize: 13 },
  input: { minHeight: 26, paddingHorizontal: 0, paddingVertical: 0, borderWidth: 0, color: '#F5F5F5', backgroundColor: 'transparent', fontSize: 13 },
  inputError: { color: '#FFB3BD' },
  descriptionInput: { minHeight: 38, paddingTop: 2, textAlignVertical: 'top' },
  priorityField: { marginBottom: 8, padding: 12, borderRadius: 14, backgroundColor: '#101114' },
  statusRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  priorityOptions: { flexDirection: 'row', gap: 6, marginTop: 8 },
  priorityOption: { flex: 1, minHeight: 32, paddingHorizontal: 4, borderRadius: 10, borderWidth: 1, borderColor: 'transparent', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  priorityOptionText: { color: '#A6A7AE', fontSize: 10 },
  errorText: { marginTop: -3, marginBottom: 8, color: '#FF6074', fontSize: 11 },
  modalActions: { gap: 8, marginTop: 12 },
  cancelButton: { height: 30, alignItems: 'center', justifyContent: 'center' },
  cancelButtonText: { color: '#7AE5C0', fontSize: 12, fontWeight: '600' },
  createButton: { height: 48, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: '#7AE5C0' },
  createButtonText: { color: '#10231E', fontSize: 14, fontWeight: '700' },
  pickerRoot: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, justifyContent: 'center', paddingHorizontal: 18 },
  pickerCard: { padding: 18, borderRadius: 24, backgroundColor: '#1A1B20' },
  iconPickerCard: { maxHeight: '80%' },
  pickerHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pickerArrow: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: '#30333A' },
  pickerTitle: { color: '#F5F5F5', fontSize: 17, fontWeight: '700', textAlign: 'center' },
  calendarWeekLabels: { flexDirection: 'row', marginTop: 18, marginBottom: 6 },
  calendarWeekLabel: { flex: 1, color: '#85858D', fontSize: 11, textAlign: 'center' },
  calendarGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  calendarDay: { width: '14.2857%', height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  selectedCalendarDay: { backgroundColor: '#7AE5C0' },
  calendarDayText: { color: '#D5D5DA', fontSize: 13 },
  selectedCalendarDayText: { color: '#10231E', fontWeight: '700' },
  calendarTaskDot: { position: 'absolute', bottom: 5, width: 4, height: 4, borderRadius: 2, backgroundColor: '#6AD6B2' },
  selectedCalendarTaskDot: { backgroundColor: '#10231E' },
  todayButton: { height: 40, marginTop: 12, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#30333A' },
  todayButtonText: { color: '#7AE5C0', fontSize: 13, fontWeight: '600' },
  iconPickerGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginTop: 18 },
  iconPickerItem: { width: '31%', minHeight: 68, marginBottom: 8, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: '#101114' },
  selectedIconPickerItem: { backgroundColor: '#243C35' },
  iconPickerLabel: { marginTop: 6, color: '#A6A7AE', fontSize: 10, textAlign: 'center' },
  selectedIconPickerLabel: { color: '#7AE5C0', fontWeight: '600' },
});
