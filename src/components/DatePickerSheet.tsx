import React, { useEffect, useState } from 'react';
import { View, Text } from 'react-native';
import { Sheet, Button, IconButton } from './ui';
import { DayCell } from './DayCell';
import { tw } from '@/theme/tw';
import { DateKey, dayOfMonth, formatMedium, fromKey, monthGrid, monthLabel, todayKey, weekdayLabels } from '@/lib/dates';

/** Dependency-free date picker in a bottom sheet. */
export function DatePickerSheet({
  visible,
  onClose,
  title,
  value,
  onChange,
  minDate,
  maxDate,
  description,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  value: DateKey | null;
  onChange: (d: DateKey) => void;
  minDate?: DateKey;
  maxDate?: DateKey;
  description?: string;
}) {
  const [picked, setPicked] = useState<DateKey | null>(value);
  const [view, setView] = useState(() => {
    const d = fromKey(value ?? maxDate ?? todayKey());
    return { year: d.getFullYear(), month: d.getMonth() };
  });

  useEffect(() => {
    if (!visible) return;
    setPicked(value);
    const base = value ?? maxDate;
    if (base) {
      const d = fromKey(base);
      setView({ year: d.getFullYear(), month: d.getMonth() });
    }
  }, [visible, value, maxDate]);

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={title}
      footer={
        <Button
          title={picked ? `Use ${formatMedium(picked)}` : 'Pick a date'}
          disabled={!picked}
          onPress={() => {
            if (picked) onChange(picked);
            onClose();
          }}
        />
      }
    >
      {description ? <Text className={`text-sm mb-3 ${tw.muted}`}>{description}</Text> : null}
      <MiniCalendar
        value={picked}
        onSelect={setPicked}
        minDate={minDate}
        maxDate={maxDate}
        view={view}
        onViewChange={setView}
      />
    </Sheet>
  );
}

type MonthView = { year: number; month: number };

/** Month grid with navigation, used inline (onboarding) and inside the picker sheet. */
export function MiniCalendar({
  value,
  onSelect,
  minDate,
  maxDate,
  view,
  onViewChange,
}: {
  value: DateKey | null;
  onSelect: (d: DateKey) => void;
  minDate?: DateKey;
  maxDate?: DateKey;
  view: MonthView;
  onViewChange: (v: MonthView) => void;
}) {
  const shift = (delta: number) => {
    const d = new Date(view.year, view.month + delta, 1);
    onViewChange({ year: d.getFullYear(), month: d.getMonth() });
  };
  const picked = value;
  const setPicked = onSelect;
  return (
    <View>
        <View className="flex-row items-center justify-between mb-2">
          <IconButton icon="chevron-back" accessibilityLabel="Previous month" onPress={() => shift(-1)} size={34} />
          <Text className={`text-base font-extrabold ${tw.ink}`}>{monthLabel(view.year, view.month)}</Text>
          <IconButton icon="chevron-forward" accessibilityLabel="Next month" onPress={() => shift(1)} size={34} />
        </View>
        <View className="flex-row mb-1">
          {weekdayLabels(1).map((d) => (
            <Text key={d} className={`flex-1 text-center text-[11px] font-bold ${tw.muted}`}>
              {d.charAt(0)}
            </Text>
          ))}
        </View>
        {monthGrid(view.year, view.month, 1).map((week, wi) => (
          <View key={wi} className="flex-row mb-1">
            {week.map((d, di) => (
              <View key={di} className="flex-1 items-center">
                {d ? (
                  <DayCell
                    label={String(dayOfMonth(d))}
                    kind={d === picked ? 'period' : 'none'}
                    disabled={(minDate !== undefined && d < minDate) || (maxDate !== undefined && d > maxDate)}
                    onPress={() => setPicked(d)}
                    size={36}
                  />
                ) : null}
              </View>
            ))}
          </View>
        ))}
    </View>
  );
}
