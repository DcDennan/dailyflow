import { SymbolView } from 'expo-symbols';
import Storage from 'expo-sqlite/kv-store';
import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  Easing,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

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
  completed: boolean;
};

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
  return Number(match[1]) * 60 + Number(match[2]);
};

const normalizeTask = (rawTask: Partial<Task>, index: number): Task => {
  const category = rawTask.category ?? 'other';
  return {
    id: rawTask.id ?? `task-${Date.now()}-${index}`,
    title: rawTask.title ?? '',
    description: rawTask.description ?? '',
    date: rawTask.date ?? toDateKey(new Date()),
    time: rawTask.time ?? '09:00 – 10:00',
    icon: rawTask.icon && rawTask.icon in taskIconNames ? rawTask.icon : category,
    category,
    priority: rawTask.priority ?? 'normal',
    completed: rawTask.completed ?? false,
  };
};

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const todayDate = toDateKey(new Date());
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
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [taskFilter, setTaskFilter] = useState<'all' | 'active' | 'urgent'>('all');
  const [isDatePickerVisible, setDatePickerVisible] = useState(false);
  const [datePickerMonth, setDatePickerMonth] = useState(() => new Date());
  const [isIconPickerVisible, setIconPickerVisible] = useState(false);
  const [isKeyboardVisible, setKeyboardVisible] = useState(false);
  const [keyboardProgress] = useState(() => new Animated.Value(0));
  const keyboardAnimation = useRef<Animated.CompositeAnimation | null>(null);
  const [taskAnimationState, setTaskAnimationState] = useState<{ id: string; value: Animated.Value } | null>(null);
  const [progressAnimation] = useState(() => new Animated.Value(0));

  useEffect(() => {
    let isMounted = true;
    Storage.getItem(TASKS_STORAGE_KEY)
      .then((serializedTasks) => {
        if (!isMounted) return;
        if (!serializedTasks) {
          setTasks([]);
        } else {
          try {
            const parsedTasks = JSON.parse(serializedTasks) as Partial<Task>[];
            setTasks(Array.isArray(parsedTasks) ? parsedTasks.map(normalizeTask) : []);
          } catch {
            setTasks([]);
          }
        }
        setTasksLoaded(true);
      })
      .catch(() => {
        if (isMounted) setTasksLoaded(true);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    if (isTasksLoaded) {
      Storage.setItem(TASKS_STORAGE_KEY, JSON.stringify(tasks)).catch(() => undefined);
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
    if (taskFilter === 'active') return !task.completed;
    if (taskFilter === 'urgent') return task.priority === 'high';
    return true;
  }).sort((first, second) => getTimeStartMinutes(first.time) - getTimeStartMinutes(second.time));
  const completedCount = selectedDateTasks.filter((task) => task.completed).length;
  const totalCount = selectedDateTasks.length;
  const remainingCount = totalCount - completedCount;
  const progressPercent = totalCount === 0 ? 0 : Math.round((completedCount / totalCount) * 100);
  const nextTask = selectedDateTasks
    .filter((task) => !task.completed)
    .sort((first, second) => getTimeStartMinutes(first.time) - getTimeStartMinutes(second.time))[0];

  useEffect(() => {
    Animated.timing(progressAnimation, {
      toValue: progressPercent,
      duration: 260,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [progressAnimation, progressPercent]);

  const getTaskAnimation = (task: Task) => taskAnimationState?.id === task.id ? taskAnimationState.value : null;

  const toggleTask = (task: Task) => {
    const nextCompleted = !task.completed;
    setTasks((currentTasks) => currentTasks.map((currentTask) => (
      currentTask.id === task.id ? { ...currentTask, completed: nextCompleted } : currentTask
    )));
    const animation = new Animated.Value(task.completed ? 1 : 0);
    setTaskAnimationState({ id: task.id, value: animation });
    Animated.spring(animation, {
      toValue: nextCompleted ? 1 : 0,
      friction: 7,
      tension: 80,
      useNativeDriver: false,
    }).start(() => {
      setTaskAnimationState((currentAnimation) => currentAnimation?.id === task.id ? null : currentAnimation);
    });
  };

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
    setDatePickerMonth(fromDateKey(dateKey));
    setDatePickerVisible(true);
    if (updateTaskDate) setTaskDate(dateKey);
  };

  const openCreateTask = () => {
    setEditingTaskId(null);
    setTaskTitle('');
    setTaskDescription('');
    setTaskDate(selectedDate);
    setTaskTime('09:00 – 10:00');
    setTaskIcon('personal');
    setTaskCategory('personal');
    setTaskPriority('normal');
    setTitleError('');
    setModalVisible(true);
  };

  const closeCreateTask = () => {
    setModalVisible(false);
    setTitleError('');
    setEditingTaskId(null);
  };

  const openEditTask = (task: Task) => {
    setEditingTaskId(task.id);
    setTaskTitle(task.title);
    setTaskDescription(task.description);
    setTaskDate(task.date);
    setTaskTime(task.time);
    setTaskIcon(task.icon);
    setTaskCategory(task.category);
    setTaskPriority(task.priority);
    setTitleError('');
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
            setTasks((currentTasks) => currentTasks.filter((currentTask) => currentTask.id !== task.id));
          },
        },
      ],
    );
  };

  const openTaskMenu = (task: Task) => {
    Alert.alert(task.title, undefined, [
      { text: 'Редактировать', onPress: () => openEditTask(task) },
      { text: 'Удалить', style: 'destructive', onPress: () => confirmDeleteTask(task) },
      { text: 'Отмена', style: 'cancel' },
    ]);
  };

  const createTask = () => {
    const title = taskTitle.trim();
    if (!title) {
      setTitleError('Введите название задачи');
      return;
    }

    if (editingTaskId) {
      setTasks((currentTasks) => currentTasks.map((task) => (
        task.id === editingTaskId
          ? {
            ...task,
            title,
            description: taskDescription.trim(),
            date: taskDate,
            time: taskTime.trim() || '09:00 – 10:00',
            icon: taskIcon,
            category: taskCategory,
            priority: taskPriority,
          }
          : task
      )));
    } else {
      setTasks((currentTasks) => [
        ...currentTasks,
        {
          id: `task-${Date.now()}`,
          title,
          description: taskDescription.trim(),
          date: taskDate,
          time: taskTime.trim() || '09:00 – 10:00',
          icon: taskIcon,
          category: taskCategory,
          priority: taskPriority,
          completed: false,
        },
      ]);
    }
    setModalVisible(false);
    setTitleError('');
    setEditingTaskId(null);
  };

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
            <Text style={styles.title}>Главное</Text>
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
              <View style={styles.progressRingBase} />
                <Animated.View style={[styles.progressRingProgressClip, { width: progressAnimation.interpolate({ inputRange: [0, 50, 100], outputRange: [0, 38, 38], extrapolate: 'clamp' }) }]}>
                <View style={styles.progressRingProgress} />
                </Animated.View>
                <Animated.View style={[styles.progressRingProgressLeftClip, { width: progressAnimation.interpolate({ inputRange: [0, 50, 100], outputRange: [0, 0, 38], extrapolate: 'clamp' }) }]}>
                  <View style={[styles.progressRingProgress, styles.progressRingProgressLeft]} />
                </Animated.View>
              <Text style={styles.progressLabel}>{progressPercent}%</Text>
            </View>
            <View>
              <Text style={styles.infoValue}>{completedCount} из {totalCount}</Text>
              <Text style={styles.infoCaption}>задач</Text>
            </View>
          </View>
          <View style={[styles.infoCard, styles.meetingCard]}>
            <View style={styles.meetingHeader}>
              <SymbolView
                name={nextTask ? taskIconNames[nextTask.icon] : { ios: 'calendar', android: 'calendar_month', web: 'calendar_month' }}
                tintColor="#6AD6B2"
                size={19}
              />
              {nextTask && <View style={[styles.priorityDot, { backgroundColor: priorityColors[nextTask.priority] }]} />}
            </View>
            <Text style={styles.meetingTitle} numberOfLines={1}>{nextTask ? nextTask.title : 'Нет задач'}</Text>
            <Text style={styles.infoCaption}>{nextTask ? getTaskCategoryLabel(nextTask.category) : 'На эту дату всё выполнено'}</Text>
            <Text style={styles.meetingTime}>{nextTask?.time ?? '—'}</Text>
          </View>
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>{selectedDate === todayDate ? 'Задачи на сегодня' : `Задачи на ${formatShortDate(selectedDate)}`}</Text>
          <Text style={styles.sectionCount}>{remainingCount} осталось</Text>
        </View>
        <View style={styles.filterRow}>
          <Pressable onPress={() => setTaskFilter('all')} style={[styles.filter, taskFilter === 'all' && styles.activeFilter]}>
            <Text style={taskFilter === 'all' ? styles.activeFilterText : styles.filterText}>Все</Text>
          </Pressable>
          <Pressable onPress={() => setTaskFilter('active')} style={[styles.filter, taskFilter === 'active' && styles.activeFilter]}>
            <Text style={taskFilter === 'active' ? styles.activeFilterText : styles.filterText}>◉ В работе</Text>
          </Pressable>
          <Pressable onPress={() => setTaskFilter('urgent')} style={[styles.filter, taskFilter === 'urgent' && styles.activeFilter]}>
            <Text style={taskFilter === 'urgent' ? styles.activeFilterText : styles.filterText}>ϟ Срочные</Text>
          </Pressable>
        </View>

        <ScrollView
          style={styles.taskList}
          contentContainerStyle={styles.taskListContent}
          showsVerticalScrollIndicator={false}
          bounces={false}
          alwaysBounceVertical={false}
          overScrollMode="never"
          contentInsetAdjustmentBehavior="never"
        >
          {visibleTasks.map((task) => (
            <Pressable
              key={task.id}
              onPress={() => openEditTask(task)}
              style={styles.taskCard}
            >
              <View style={[styles.taskAccent, { backgroundColor: task.completed ? '#5F756D' : priorityColors[task.priority] }]} />
              <View style={[styles.taskIcon, { backgroundColor: task.completed ? '#263A35' : `${priorityColors[task.priority]}22` }]}>
                <SymbolView name={taskIconNames[task.icon]} tintColor={task.completed ? '#7AE5C0' : priorityColors[task.priority]} size={18} />
              </View>
              <View style={styles.taskBody}>
                <Animated.Text
                  style={[
                    styles.taskTitle,
                    task.completed && styles.taskTitleCompleted,
                    { color: getTaskAnimation(task)?.interpolate({ inputRange: [0, 1], outputRange: ['#D5D5DA', '#858F8A'] }) ?? (task.completed ? '#858F8A' : '#D5D5DA') },
                  ]}
                  numberOfLines={1}
                >
                  {task.title}
                </Animated.Text>
                <View style={styles.taskMeta}>
                  <Text style={[styles.taskTag, { color: task.completed ? '#858F8A' : priorityColors[task.priority] }]}>{getTaskCategoryLabel(task.category)}</Text>
                  <View style={[styles.priorityDot, { backgroundColor: task.completed ? '#858F8A' : priorityColors[task.priority] }]} />
                  <Text style={styles.taskTime}>◷ {task.time}</Text>
                </View>
              </View>
              <Pressable
                onPress={(event) => {
                  event.stopPropagation();
                  toggleTask(task);
                }}
                style={styles.taskCheckboxButton}
                hitSlop={6}
              >
                <Animated.View
                  style={[
                    styles.taskCheckbox,
                    {
                      backgroundColor: getTaskAnimation(task)?.interpolate({ inputRange: [0, 1], outputRange: ['transparent', '#7AE5C0'] }) ?? (task.completed ? '#7AE5C0' : 'transparent'),
                      borderColor: getTaskAnimation(task)?.interpolate({ inputRange: [0, 1], outputRange: ['#9A9CA5', '#7AE5C0'] }) ?? (task.completed ? '#7AE5C0' : '#9A9CA5'),
                    },
                  ]}
                >
                  <Animated.View style={{ opacity: getTaskAnimation(task) ?? (task.completed ? 1 : 0) }}>
                    <SymbolView name={{ ios: 'checkmark', android: 'check', web: 'check' }} tintColor="#10231E" size={12} />
                  </Animated.View>
                </Animated.View>
              </Pressable>
              <Pressable
                onPress={(event) => {
                  event.stopPropagation();
                  openTaskMenu(task);
                }}
                style={styles.taskMenuButton}
                hitSlop={6}
              >
                <SymbolView name={{ ios: 'ellipsis', android: 'more_vert', web: 'more_vert' }} tintColor="#A6A7AE" size={18} />
              </Pressable>
            </Pressable>
          ))}
          {visibleTasks.length === 0 && <Text style={styles.emptyTasks}>На эту дату задач пока нет</Text>}
        </ScrollView>

        <View style={styles.completedRow}>
          <View style={styles.completedIcon}><Text style={styles.completedIconText}>✓</Text></View>
          <Text style={styles.completedText}>Выполнено · {completedCount}</Text>
          <Text style={styles.chevron}>⌄</Text>
        </View>

        <Pressable style={styles.addButton} onPress={openCreateTask}>
          <Text style={styles.addIcon}>＋</Text>
          <Text style={styles.addButtonText}>Добавить задачу</Text>
        </Pressable>
      </View>

      <Modal visible={isModalVisible} transparent animationType="fade" onRequestClose={closeCreateTask}>
        <KeyboardAvoidingView
          style={styles.modalRoot}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          keyboardVerticalOffset={0}
        >
          <Pressable style={styles.modalBackdrop} onPress={closeCreateTask} />
          <Animated.View
            style={[
              styles.modalCard,
              {
                paddingBottom: keyboardProgress.interpolate({
                  inputRange: [0, 1],
                  outputRange: [insets.bottom + 16, 14],
                }),
              },
            ]}
          >
            <View style={styles.modalHandle} />
            <Pressable style={styles.modalClose} onPress={closeCreateTask}>
              <SymbolView
                name={{ ios: 'xmark', android: 'close', web: 'close' }}
                tintColor="#C7C8CD"
                size={14}
              />
            </Pressable>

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

            <ScrollView
              style={styles.modalFieldsScroll}
              contentContainerStyle={styles.modalFieldsContent}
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

              <Pressable style={styles.fieldCard} onPress={() => setIconPickerVisible(true)}>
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
                    onChangeText={setTaskTime}
                    placeholder="09:00 – 10:00"
                    placeholderTextColor="#9A9CA5"
                    style={styles.input}
                  />
                </View>
              </View>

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
            </ScrollView>

            <View style={styles.modalActions}>
              <Pressable style={styles.createButton} onPress={createTask}>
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
                <Pressable style={styles.cancelButton} onPress={closeCreateTask}>
                  <Text style={styles.cancelButtonText}>Отмена</Text>
                </Pressable>
              </Animated.View>
            </View>
          </Animated.View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal visible={isDatePickerVisible} transparent animationType="fade" onRequestClose={() => setDatePickerVisible(false)}>
        <View style={styles.pickerRoot}>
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
        </View>
      </Modal>

      <Modal visible={isIconPickerVisible} transparent animationType="fade" onRequestClose={() => setIconPickerVisible(false)}>
        <View style={styles.pickerRoot}>
          <Pressable style={styles.modalBackdrop} onPress={() => setIconPickerVisible(false)} />
          <View style={[styles.pickerCard, styles.iconPickerCard, { paddingBottom: insets.bottom + 16 }]}>
            <View style={styles.modalHandle} />
            <Text style={styles.pickerTitle}>Категория задачи</Text>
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
          </View>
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
  filter: { paddingHorizontal: 16, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: '#1A1B20' },
  activeFilter: { backgroundColor: '#7AE5C0' },
  filterText: { color: '#A6A7AE', fontSize: 11 },
  activeFilterText: { color: '#10231E', fontSize: 11, fontWeight: '600' },
  taskList: { flex: 1, minHeight: 0 },
  taskListContent: { gap: 6 },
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
  emptyTasks: { paddingVertical: 20, color: '#85858D', textAlign: 'center', fontSize: 13 },
  modalRoot: { flex: 1, justifyContent: 'flex-end' },
  modalBackdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(0, 0, 0, 0.7)' },
  modalCard: { maxHeight: '100%', flexShrink: 1, paddingHorizontal: 18, paddingTop: 10, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: '#1A1B20' },
  modalHandle: { width: 38, height: 4, marginBottom: 10, borderRadius: 2, alignSelf: 'center', backgroundColor: '#777A83' },
  modalClose: { position: 'absolute', top: 14, right: 18, width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: '#30333A' },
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
  priorityOptions: { flexDirection: 'row', gap: 6, marginTop: 8 },
  priorityOption: { flex: 1, minHeight: 32, paddingHorizontal: 4, borderRadius: 10, borderWidth: 1, borderColor: 'transparent', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  priorityOptionText: { color: '#A6A7AE', fontSize: 10 },
  errorText: { marginTop: -3, marginBottom: 8, color: '#FF6074', fontSize: 11 },
  modalActions: { gap: 8, marginTop: 12 },
  cancelButton: { height: 30, alignItems: 'center', justifyContent: 'center' },
  cancelButtonText: { color: '#7AE5C0', fontSize: 12, fontWeight: '600' },
  createButton: { height: 48, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: '#7AE5C0' },
  createButtonText: { color: '#10231E', fontSize: 14, fontWeight: '700' },
  pickerRoot: { flex: 1, justifyContent: 'center', paddingHorizontal: 18 },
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
