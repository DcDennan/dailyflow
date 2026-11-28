import { Tabs, TabList, TabTrigger, TabSlot, TabTriggerSlotProps, TabListProps } from 'expo-router/ui';
import { Pressable, StyleSheet, Text, View } from 'react-native';

const tabs = [
  { name: 'index', href: '/', label: '⌂', title: 'Главная' },
  { name: 'calendar', href: '/calendar', label: '▣', title: 'Календарь' },
  { name: 'stats', href: '/stats', label: '▥', title: 'Статистика' },
  { name: 'settings', href: '/settings', label: '⚙', title: 'Настройки' },
] as const;

export default function AppTabs() {
  return (
    <Tabs>
      <TabSlot style={styles.tabSlot} />
      <TabList asChild>
        <CustomTabList>
          {tabs.map((tab) => (
            <TabTrigger key={tab.name} name={tab.name} href={tab.href} asChild>
              <TabButton icon={tab.label}>{tab.title}</TabButton>
            </TabTrigger>
          ))}
        </CustomTabList>
      </TabList>
    </Tabs>
  );
}

export function TabButton({ children, icon, isFocused, ...props }: TabTriggerSlotProps & { icon: string }) {
  const { ref: _ref, ...pressableProps } = props;

  return (
    <Pressable {...pressableProps} style={({ pressed }) => [styles.tabButton, pressed && styles.pressed]}>
      <Text style={[styles.tabIcon, isFocused && styles.focusedText]}>{icon}</Text>
      <Text style={[styles.tabLabel, isFocused && styles.focusedText]}>{children}</Text>
    </Pressable>
  );
}

export function CustomTabList(props: TabListProps) {
  return (
    <View {...props} style={styles.tabListContainer}>
      <View style={styles.innerContainer}>{props.children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  tabSlot: {
    height: '100%',
  },
  tabListContainer: {
    position: 'absolute',
    bottom: 0,
    width: '100%',
    paddingHorizontal: 10,
    paddingTop: 8,
    paddingBottom: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  innerContainer: {
    width: '100%',
    maxWidth: 800,
    minHeight: 58,
    paddingHorizontal: 5,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    backgroundColor: '#101114',
  },
  tabButton: {
    minWidth: 70,
    minHeight: 48,
    paddingHorizontal: 7,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabIcon: {
    color: '#A6A7AE',
    fontSize: 18,
    lineHeight: 20,
  },
  tabLabel: {
    marginTop: 2,
    color: '#A6A7AE',
    fontSize: 9,
  },
  focusedText: {
    color: '#7AE5C0',
  },
  pressed: {
    opacity: 0.7,
  },
});
