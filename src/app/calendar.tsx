import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BottomTabInset } from '@/constants/theme';

export default function CalendarScreen() {
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.container, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + BottomTabInset }]}>
      <Text style={styles.title}>Календарь</Text>
      <Text style={styles.caption}>Экран-заглушка</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 16, backgroundColor: '#000000' },
  title: { color: '#F5F5F5', fontSize: 22, fontWeight: '700' },
  caption: { marginTop: 8, color: '#85858D', fontSize: 12 },
});
