import React, { useMemo, useRef, useState } from 'react';
import { View, Text, ScrollView } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Header, Footer, Button } from '@/components/ui';
import { DayCell } from '@/components/DayCell';
import type { AppNavigationProp } from '@/navigation/types';
import { useHealth } from '@/context/HealthContext';
import { tw } from '@/theme/tw';
import { addDaysKey, dayOfMonth, fromKey, monthGrid, monthLabel, weekdayLabels } from '@/lib/dates';

const MONTHS_BACK = 6;

export function LogPeriodScreen() {
  const navigation = useNavigation<AppNavigationProp>();
  const { today, periodDates, setPeriodDates, model, dayInfo } = useHealth();
  const [selected, setSelected] = useState<Set<string>>(() => new Set(periodDates));
  const scrollRef = useRef<any>(null);
  const scrolledOnce = useRef(false);

  const months = useMemo(() => {
    const t = fromKey(today);
    return Array.from({ length: MONTHS_BACK + 1 }, (_, i) => {
      const d = new Date(t.getFullYear(), t.getMonth() - MONTHS_BACK + i, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  }, [today]);

  const toggle = (key: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
        return next;
      }
      const isolated = !prev.has(addDaysKey(key, -1)) && !prev.has(addDaysKey(key, 1)) && !prev.has(addDaysKey(key, -2));
      if (isolated) {
        // A new period: pre-fill the usual length (never into the future) — people can untick extra days.
        for (let i = 0; i < model.avgPeriodLength; i++) {
          const d = addDaysKey(key, i);
          if (d > today) break;
          next.add(d);
        }
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const changed =
    selected.size !== periodDates.length || periodDates.some((d) => !selected.has(d));

  const save = () => {
    setPeriodDates(Array.from(selected));
    navigation.goBack();
  };

  return (
    <View className={`flex-1 ${tw.canvas}`}>
      <Header title="Period dates" subtitle="Tap the days you bled" back="close" />
      <ScrollView
        ref={scrollRef}
        className="flex-1"
        contentContainerClassName="px-4 pb-6"
        onContentSizeChange={() => {
          if (scrolledOnce.current) return;
          scrolledOnce.current = true;
          scrollRef.current?.scrollToEnd({ animated: false });
        }}
        showsVerticalScrollIndicator={false}
      >
        <Text className={`text-sm mb-3 leading-5 ${tw.muted}`}>
          Tapping the first day of a period fills in your usual {model.avgPeriodLength} days. Tap any day to add or remove it.
        </Text>
        {months.map(({ year, month }) => (
          <View key={`${year}-${month}`} className={`${tw.card} p-3 mb-3`}>
            <Text className={`text-base font-extrabold mb-2 ml-1 ${tw.ink}`}>{monthLabel(year, month)}</Text>
            <View className="flex-row mb-1">
              {weekdayLabels(1).map((d) => (
                <Text key={d} className={`flex-1 text-center text-[11px] font-bold ${tw.muted}`}>
                  {d.charAt(0)}
                </Text>
              ))}
            </View>
            {monthGrid(year, month, 1).map((week, wi) => (
              <View key={wi} className="flex-row mb-1">
                {week.map((d, di) => (
                  <View key={di} className="flex-1 items-center">
                    {d ? (
                      <DayCell
                        label={String(dayOfMonth(d))}
                        kind={selected.has(d) ? 'period' : dayInfo(d).kind === 'predictedPeriod' ? 'predictedPeriod' : 'none'}
                        isToday={d === today}
                        disabled={d > today}
                        onPress={() => toggle(d)}
                        size={38}
                      />
                    ) : null}
                  </View>
                ))}
              </View>
            ))}
          </View>
        ))}
      </ScrollView>
      <Footer>
        <Button title={changed ? 'Save period dates' : 'Done'} icon="checkmark" onPress={changed ? save : () => navigation.goBack()} />
      </Footer>
    </View>
  );
}
