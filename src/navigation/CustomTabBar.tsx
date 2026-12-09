import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { Icon, type IconName } from '@/components/Icon';
import { useColors } from '@/context/ThemeContext';
import { tw } from '@/theme/tw';

type TabKey = 'Home' | 'Calendar' | 'LogTab' | 'Statistics' | 'Profile';

const TABS: { key: TabKey; label: string; icon: IconName; activeIcon: IconName }[] = [
  { key: 'Home', label: 'Today', icon: 'home-outline', activeIcon: 'home' },
  { key: 'Calendar', label: 'Calendar', icon: 'calendar-outline', activeIcon: 'calendar' },
  { key: 'LogTab', label: 'Log', icon: 'add', activeIcon: 'add' },
  { key: 'Statistics', label: 'Insights', icon: 'stats-chart-outline', activeIcon: 'stats-chart' },
  { key: 'Profile', label: 'You', icon: 'person-outline', activeIcon: 'person' },
];

export function CustomTabBar({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const c = useColors();

  return (
    <View
      className={`absolute bottom-0 left-0 right-0 flex-row items-end justify-around px-2 pt-2 border-t ${tw.surface} ${tw.border}`}
      style={{
        paddingBottom: Math.max(insets.bottom, 10),
        shadowColor: '#000',
        shadowOpacity: c.isDark ? 0 : 0.06,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: -4 },
        elevation: 12,
      }}
      accessibilityRole="tablist"
    >
      {TABS.map((tab) => {
        const routeIndex = state.routes.findIndex((r) => r.name === tab.key);
        const isActive = state.index === routeIndex;

        if (tab.key === 'LogTab') {
          return (
            <Pressable
              key={tab.key}
              onPress={() => navigation.getParent()?.navigate('SymptomsLog')}
              accessibilityRole="button"
              accessibilityLabel="Log today"
              className="items-center -mt-6 active:opacity-80"
            >
              <View
                className={`w-14 h-14 rounded-full items-center justify-center border-4 ${tw.roseBg} border-canvas dark:border-canvas-night`}
                style={{ shadowColor: c.rose, shadowOpacity: 0.35, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 6 }}
              >
                <Icon name="add" size={30} color="#FFFFFF" />
              </View>
              <Text className={`text-[10px] font-bold mt-0.5 ${tw.muted}`}>{tab.label}</Text>
            </Pressable>
          );
        }

        return (
          <Pressable
            key={tab.key}
            onPress={() => {
              const event = navigation.emit({ type: 'tabPress', target: state.routes[routeIndex]?.key, canPreventDefault: true });
              if (!isActive && !event.defaultPrevented) navigation.navigate(tab.key);
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: isActive }}
            accessibilityLabel={tab.label}
            className="items-center px-3 py-1 min-w-[60px] active:opacity-70"
          >
            <Icon name={isActive ? tab.activeIcon : tab.icon} size={23} color={isActive ? c.rose : c.muted} />
            <Text className={`text-[10px] font-bold mt-0.5 ${isActive ? tw.rose : tw.muted}`}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
