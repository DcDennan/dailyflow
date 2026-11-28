import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const weekDays = [
  { label: 'Пн', date: '23' },
  { label: 'Вт', date: '24' },
  { label: 'Ср', date: '25' },
  { label: 'Чт', date: '26' },
  { label: 'Пт', date: '27' },
  { label: 'Сб', date: '28', selected: true },
  { label: 'Вс', date: '29' },
];

const tasks = [
  { color: '#FF6074', icon: '⚡', title: 'Подготовить презентацию', tag: 'Срочная', time: '03:00 – 04:00' },
  { color: '#F6D447', icon: '⚑', title: 'Тренировка', tag: 'Привычка', time: '07:00 – 08:00' },
  { color: '#4D9BFF', icon: '♙', title: 'Позвонить родителям', tag: 'Личное', time: '12:00 – 12:30' },
  { color: '#FF9A45', icon: '▣', title: 'Разобрать рабочую почту', tag: 'Работа', time: '15:00 – 16:00' },
];

export default function HomeScreen() {
  const insets = useSafeAreaInsets();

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
            <Text style={styles.subtitle}>Суббота, 28 ноября 2026</Text>
          </View>
          <View style={styles.headerButton}>
            <Text style={styles.headerIcon}>▣</Text>
          </View>
        </View>

        <View style={styles.weekCard}>
          {weekDays.map((day) => (
            <View key={day.date} style={[styles.day, day.selected && styles.selectedDay]}>
              <Text style={[styles.dayLabel, day.selected && styles.selectedDayText]}>{day.label}</Text>
              <Text style={[styles.dayDate, day.selected && styles.selectedDayText]}>{day.date}</Text>
              <View style={[styles.dayDot, day.selected && styles.selectedDayDot]} />
            </View>
          ))}
        </View>

        <View style={styles.infoRow}>
          <View style={[styles.infoCard, styles.progressCard]}>
            <View style={styles.progressRing}>
              <View style={styles.progressRingBase} />
              <View style={styles.progressRingProgressClip}>
                <View style={styles.progressRingProgress} />
              </View>
              <Text style={styles.progressLabel}>50%</Text>
            </View>
            <View>
              <Text style={styles.infoValue}>6 из 12</Text>
              <Text style={styles.infoCaption}>задач</Text>
            </View>
          </View>
          <View style={[styles.infoCard, styles.meetingCard]}>
            <Text style={styles.meetingIcon}>▣</Text>
            <Text style={styles.meetingTitle}>Через 2 часа</Text>
            <Text style={styles.infoCaption}>Важная встреча</Text>
            <Text style={styles.meetingTime}>04:00 – 05:00</Text>
          </View>
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Задачи на сегодня</Text>
          <Text style={styles.sectionCount}>6 из 12</Text>
        </View>
        <View style={styles.filterRow}>
          <View style={[styles.filter, styles.activeFilter]}><Text style={styles.activeFilterText}>Все</Text></View>
          <View style={styles.filter}><Text style={styles.filterText}>◉ В работе</Text></View>
          <View style={styles.filter}><Text style={styles.filterText}>ϟ Срочные</Text></View>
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
          {tasks.map((task) => (
            <View key={task.title} style={styles.taskCard}>
              <View style={[styles.taskAccent, { backgroundColor: task.color }]} />
              <View style={[styles.taskIcon, { backgroundColor: `${task.color}22` }]}>
                <Text style={[styles.taskIconText, { color: task.color }]}>{task.icon}</Text>
              </View>
              <View style={styles.taskBody}>
                <Text style={styles.taskTitle}>{task.title}</Text>
                <View style={styles.taskMeta}>
                  <Text style={[styles.taskTag, { color: task.color }]}>{task.tag}</Text>
                  <Text style={styles.taskTime}>◷ {task.time}</Text>
                </View>
              </View>
              <View style={styles.taskCheckbox} />
            </View>
          ))}
        </ScrollView>

        <View style={styles.completedRow}>
          <View style={styles.completedIcon}><Text style={styles.completedIconText}>✓</Text></View>
          <Text style={styles.completedText}>Выполнено · 6</Text>
          <Text style={styles.chevron}>⌄</Text>
        </View>

        <View style={styles.addButton}>
          <Text style={styles.addIcon}>＋</Text>
          <Text style={styles.addButtonText}>Добавить задачу</Text>
        </View>
      </View>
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
  headerIcon: { color: '#B9BBC2', fontSize: 20 },
  weekCard: { height: 68, paddingHorizontal: 6, borderRadius: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#1A1B20' },
  day: { width: 42, height: 58, borderRadius: 14, alignItems: 'center', justifyContent: 'center', gap: 2 },
  selectedDay: { backgroundColor: '#7AE5C0' },
  dayLabel: { color: '#85858D', fontSize: 11 },
  dayDate: { color: '#D5D5DA', fontSize: 13, fontWeight: '600' },
  selectedDayText: { color: '#10231E' },
  dayDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: '#6AD6B2' },
  selectedDayDot: { backgroundColor: '#10231E' },
  infoRow: { flexDirection: 'row', gap: 8 },
  infoCard: { height: 104, borderRadius: 16, backgroundColor: '#1A1B20' },
  progressCard: { flex: 1, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
  meetingCard: { flex: 1.15, padding: 12 },
  progressRing: { width: 76, height: 76, alignItems: 'center', justifyContent: 'center' },
  progressRingBase: { position: 'absolute', width: 76, height: 76, borderRadius: 38, borderWidth: 8, borderColor: '#31403B' },
  progressRingProgressClip: { position: 'absolute', right: 0, width: 38, height: 76, overflow: 'hidden' },
  progressRingProgress: { position: 'absolute', left: -38, width: 76, height: 76, borderRadius: 38, borderWidth: 8, borderColor: '#8FB9A8' },
  progressLabel: { color: '#F5F5F5', fontSize: 16, fontWeight: '600' },
  infoValue: { color: '#F5F5F5', fontSize: 15, fontWeight: '600' },
  infoCaption: { marginTop: 3, color: '#85858D', fontSize: 11 },
  meetingIcon: { color: '#6AD6B2', fontSize: 20 },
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
  taskMeta: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 },
  taskTag: { fontSize: 10 },
  taskTime: { color: '#85858D', fontSize: 10 },
  taskCheckbox: { width: 18, height: 18, marginRight: 12, borderRadius: 9, borderWidth: 1.5, borderColor: '#9A9CA5' },
  completedRow: { height: 42, paddingHorizontal: 12, borderRadius: 12, flexDirection: 'row', alignItems: 'center', backgroundColor: '#1A1B20' },
  completedIcon: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: '#2D846D' },
  completedIconText: { color: '#BFF6E3', fontSize: 14, fontWeight: '700' },
  completedText: { marginLeft: 9, color: '#C7C8CD', fontSize: 12 },
  chevron: { marginLeft: 'auto', color: '#A6A7AE', fontSize: 20 },
  addButton: { height: 52, borderRadius: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#7AE5C0' },
  addIcon: { color: '#10231E', fontSize: 24, lineHeight: 24 },
  addButtonText: { color: '#10231E', fontSize: 15, fontWeight: '700' },
});
