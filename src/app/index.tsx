import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BottomTabInset } from '@/constants/theme';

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
    <ScrollView
      style={[styles.container, { paddingTop: insets.top }]}
      contentContainerStyle={{ paddingBottom: insets.bottom + BottomTabInset + 16 }}
      showsVerticalScrollIndicator={false}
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

        <View style={styles.taskList}>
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
        </View>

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
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000000' },
  content: { paddingHorizontal: 10, gap: 10 },
  header: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { color: '#F5F5F5', fontSize: 22, fontWeight: '700' },
  subtitle: { marginTop: 2, color: '#85858D', fontSize: 11 },
  headerButton: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#1A1B20' },
  headerIcon: { color: '#B9BBC2', fontSize: 18 },
  weekCard: { height: 54, paddingHorizontal: 5, borderRadius: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#1A1B20' },
  day: { width: 34, height: 48, borderRadius: 11, alignItems: 'center', justifyContent: 'center', gap: 1 },
  selectedDay: { backgroundColor: '#7AE5C0' },
  dayLabel: { color: '#85858D', fontSize: 9 },
  dayDate: { color: '#D5D5DA', fontSize: 11, fontWeight: '600' },
  selectedDayText: { color: '#10231E' },
  dayDot: { width: 3, height: 3, borderRadius: 2, backgroundColor: '#6AD6B2' },
  selectedDayDot: { backgroundColor: '#10231E' },
  infoRow: { flexDirection: 'row', gap: 10 },
  infoCard: { height: 82, borderRadius: 13, backgroundColor: '#1A1B20' },
  progressCard: { flex: 1, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 10 },
  meetingCard: { flex: 1.15, padding: 10 },
  progressRing: { width: 62, height: 62, alignItems: 'center', justifyContent: 'center' },
  progressRingBase: { position: 'absolute', width: 62, height: 62, borderRadius: 31, borderWidth: 7, borderColor: '#31403B' },
  progressRingProgressClip: { position: 'absolute', right: 0, width: 31, height: 62, overflow: 'hidden' },
  progressRingProgress: { position: 'absolute', left: -31, width: 62, height: 62, borderRadius: 31, borderWidth: 7, borderColor: '#8FB9A8' },
  progressLabel: { color: '#F5F5F5', fontSize: 14, fontWeight: '600' },
  infoValue: { color: '#F5F5F5', fontSize: 13, fontWeight: '600' },
  infoCaption: { marginTop: 2, color: '#85858D', fontSize: 10 },
  meetingIcon: { color: '#6AD6B2', fontSize: 17 },
  meetingTitle: { marginTop: -1, color: '#6AD6B2', fontSize: 13, fontWeight: '600' },
  meetingTime: { marginTop: 3, color: '#85858D', fontSize: 9 },
  sectionHeader: { marginTop: 3, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { color: '#F5F5F5', fontSize: 17, fontWeight: '700' },
  sectionCount: { color: '#85858D', fontSize: 10 },
  filterRow: { flexDirection: 'row', gap: 7 },
  filter: { paddingHorizontal: 14, height: 27, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: '#1A1B20' },
  activeFilter: { backgroundColor: '#7AE5C0' },
  filterText: { color: '#A6A7AE', fontSize: 10 },
  activeFilterText: { color: '#10231E', fontSize: 10, fontWeight: '600' },
  taskList: { gap: 6 },
  taskCard: { minHeight: 44, borderRadius: 10, flexDirection: 'row', alignItems: 'center', overflow: 'hidden', backgroundColor: '#1A1B20' },
  taskAccent: { width: 4, alignSelf: 'stretch' },
  taskIcon: { width: 30, height: 30, marginLeft: 7, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  taskIconText: { fontSize: 15 },
  taskBody: { flex: 1, marginLeft: 8 },
  taskTitle: { color: '#D5D5DA', fontSize: 11, fontWeight: '600' },
  taskMeta: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 },
  taskTag: { fontSize: 9 },
  taskTime: { color: '#85858D', fontSize: 9 },
  taskCheckbox: { width: 15, height: 15, marginRight: 10, borderRadius: 8, borderWidth: 1.5, borderColor: '#9A9CA5' },
  completedRow: { height: 34, paddingHorizontal: 10, borderRadius: 10, flexDirection: 'row', alignItems: 'center', backgroundColor: '#1A1B20' },
  completedIcon: { width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: '#2D846D' },
  completedIconText: { color: '#BFF6E3', fontSize: 12, fontWeight: '700' },
  completedText: { marginLeft: 8, color: '#C7C8CD', fontSize: 10 },
  chevron: { marginLeft: 'auto', color: '#A6A7AE', fontSize: 17 },
  addButton: { height: 42, marginTop: 4, borderRadius: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#7AE5C0' },
  addIcon: { color: '#10231E', fontSize: 21, lineHeight: 21 },
  addButtonText: { color: '#10231E', fontSize: 13, fontWeight: '700' },
});
