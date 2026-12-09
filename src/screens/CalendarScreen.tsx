import React, { useMemo, useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Screen, Card, Button, IconButton, SectionTitle, LegendDot, Badge } from '@/components/ui';
import { DayCell } from '@/components/DayCell';
import { Icon } from '@/components/Icon';
import type { AppNavigationProp } from '@/navigation/types';
import { useHealth } from '@/context/HealthContext';
import { useColors } from '@/context/ThemeContext';
import { tw } from '@/theme/tw';
import {
  dayOfMonth,
  diffDays,
  formatLong,
  formatShort,
  fromKey,
  monthGrid,
  monthLabel,
  pluralDays,
  weekdayLabels,
} from '@/lib/dates';
import { PHASE_INFO } from '@/lib/cycleEngine';
import { isLogEmpty } from '@/db/sqlite';
import { formatMetric, formatSleep } from '@/lib/units';
import { ICON_FOR_LABEL } from '@/constants/logOptions';

export function CalendarScreen() {
  const navigation = useNavigation<AppNavigationProp>();
  const c = useColors();
  const { today, dayInfo, getLog, model, status, profile, isPregnancyMode } = useHealth();
  const [selected, setSelected] = useState(today);
  const [view, setView] = useState(() => {
    const d = fromKey(today);
    return { year: d.getFullYear(), month: d.getMonth() };
  });

  const weeks = useMemo(() => monthGrid(view.year, view.month, 1), [view]);

  const shiftMonth = (delta: number) => {
    setView((v) => {
      const d = new Date(v.year, v.month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  };

  const goToday = () => {
    const d = fromKey(today);
    setView({ year: d.getFullYear(), month: d.getMonth() });
    setSelected(today);
  };

  const info = dayInfo(selected);
  const log = getLog(selected);
  const isFuture = selected > today;
  const hasDetails = !isLogEmpty({ ...log, flow: null });
  const system = profile.measurement_system;

  const chips = [
    ...(log.flow ? [`${log.flow} flow`] : []),
    ...log.moods,
    ...log.symptoms,
    ...log.digestion,
    ...(log.discharge ? [log.discharge] : []),
    ...log.sex_activity,
    ...log.physical_activity,
    ...log.other_factors,
    ...(log.tests?.pregnancy ? [`Pregnancy test: ${log.tests.pregnancy}`] : []),
    ...(log.tests?.ovulation ? [log.tests.ovulation] : []),
  ];
  const metrics = [
    log.temperature != null ? `🌡 ${formatMetric(system, 'temperature', log.temperature)}` : null,
    log.weight != null ? `⚖️ ${formatMetric(system, 'weight', log.weight)}` : null,
    log.sleep_minutes != null ? `🌙 ${formatSleep(log.sleep_minutes)}` : null,
    log.water_ml ? `💧 ${formatMetric(system, 'water', log.water_ml)}` : null,
  ].filter(Boolean) as string[];

  const kindBadge = (() => {
    switch (info.kind) {
      case 'period':
        return <Badge label="Period" />;
      case 'predictedPeriod':
        return <Badge label="Predicted period" />;
      case 'fertile':
        return <Badge label="Fertile window" tone="teal" />;
      case 'ovulation':
        return <Badge label="Predicted ovulation" tone="violet" />;
      default:
        return info.phase ? <Badge label={PHASE_INFO[info.phase].short} tone="muted" /> : null;
    }
  })();

  const upcoming = model.predictions.find((p) => p.start > today);
  const upcomingFertile = model.predictions.find((p) => p.fertileEnd >= today);

  return (
    <Screen tabBarPadding>
      <SafeAreaView edges={['top']}>
        <View className="flex-row items-center justify-between pt-2 pb-3">
          <Text className={`text-2xl font-extrabold ${tw.ink}`}>Calendar</Text>
          <Button title="Today" size="sm" variant="secondary" onPress={goToday} />
        </View>
      </SafeAreaView>

      <Card className="px-2">
        <View className="flex-row items-center justify-between px-2 mb-3">
          <IconButton icon="chevron-back" accessibilityLabel="Previous month" onPress={() => shiftMonth(-1)} size={36} />
          <Text className={`text-base font-extrabold ${tw.ink}`} accessibilityRole="header">
            {monthLabel(view.year, view.month)}
          </Text>
          <IconButton icon="chevron-forward" accessibilityLabel="Next month" onPress={() => shiftMonth(1)} size={36} />
        </View>
        <View className="flex-row mb-1">
          {weekdayLabels(1).map((d) => (
            <Text key={d} className={`flex-1 text-center text-[11px] font-bold ${tw.muted}`}>
              {d.charAt(0)}
            </Text>
          ))}
        </View>
        {weeks.map((week, wi) => (
          <View key={wi} className="flex-row mb-1">
            {week.map((d, di) => (
              <View key={di} className="flex-1 items-center">
                {d ? (
                  <DayCell
                    label={String(dayOfMonth(d))}
                    kind={dayInfo(d).kind}
                    isToday={d === today}
                    isSelected={d === selected}
                    hasLog={!isLogEmpty({ ...getLog(d), flow: null })}
                    onPress={() => setSelected(d)}
                    size={38}
                  />
                ) : null}
              </View>
            ))}
          </View>
        ))}
        <View className="flex-row flex-wrap px-2 mt-2">
          <LegendDot color={c.rose} label="Period" />
          <LegendDot color={c.rose} label="Predicted" dashed />
          <LegendDot color={c.teal} label="Fertile" />
          <LegendDot color={c.violet} label="Ovulation" />
        </View>
      </Card>

      {/* Selected day */}
      <Card>
        <View className="flex-row items-start justify-between">
          <View className="flex-1 pr-2">
            <Text className={`text-lg font-extrabold ${tw.ink}`}>{selected === today ? 'Today' : formatLong(selected)}</Text>
            <View className="flex-row items-center flex-wrap mt-1.5 gap-2">
              {kindBadge}
              {info.cycleDay ? <Badge label={`Cycle day ${info.cycleDay}`} tone="muted" /> : null}
              {!isPregnancyMode && model.hasData ? (
                <Badge label={`${info.pregnancyChance} chance`} tone={info.pregnancyChance === 'High' ? 'violet' : info.pregnancyChance === 'Medium' ? 'teal' : 'muted'} />
              ) : null}
            </View>
          </View>
        </View>

        {chips.length || metrics.length || log.note ? (
          <View className="mt-3">
            <View className="flex-row flex-wrap">
              {chips.map((item) => (
                <View key={item} className={`flex-row items-center px-3 py-1.5 rounded-full mr-2 mb-2 ${tw.surface2}`}>
                  <Icon name={ICON_FOR_LABEL[item] ?? 'ellipse'} size={13} color={c.rose} style={{ marginRight: 5 }} />
                  <Text className={`text-xs font-semibold ${tw.ink}`}>{item}</Text>
                </View>
              ))}
            </View>
            {metrics.length ? <Text className={`text-sm mt-1 ${tw.ink}`}>{metrics.join('   ')}</Text> : null}
            {log.note ? <Text className={`text-sm mt-2 italic ${tw.muted}`}>“{log.note}”</Text> : null}
          </View>
        ) : (
          <Text className={`text-sm mt-3 ${tw.muted}`}>
            {isFuture ? 'You can add a log for this day when it arrives.' : 'Nothing logged for this day yet.'}
          </Text>
        )}

        <View className="flex-row gap-3 mt-4">
          {!isFuture ? (
            <Button
              title={hasDetails || log.flow ? 'Edit log' : 'Add log'}
              icon={hasDetails ? 'create-outline' : 'add'}
              size="sm"
              className="flex-1"
              onPress={() => navigation.navigate('SymptomsLog', { date: selected })}
            />
          ) : null}
          <Button title="Edit period" icon="water-outline" size="sm" variant="secondary" className="flex-1" onPress={() => navigation.navigate('LogPeriod')} />
        </View>
      </Card>

      {!isPregnancyMode && model.hasData ? (
        <>
          <SectionTitle title="Coming up" />
          <Card>
            {upcoming ? (
              <UpcomingRow
                color={c.rose}
                icon="water"
                label={status.isLate ? 'Period is late' : 'Next period'}
                value={status.isLate ? `${pluralDays(status.daysLate)} late` : `${formatShort(upcoming.start)} · in ${pluralDays(diffDays(today, upcoming.start))}`}
                onPress={() => {
                  const d = fromKey(upcoming.start);
                  setView({ year: d.getFullYear(), month: d.getMonth() });
                  setSelected(upcoming.start);
                }}
              />
            ) : null}
            {upcomingFertile ? (
              <UpcomingRow
                color={c.teal}
                icon="leaf"
                label="Fertile window"
                value={`${formatShort(upcomingFertile.fertileStart)} – ${formatShort(upcomingFertile.fertileEnd)}`}
                onPress={() => {
                  const d = fromKey(upcomingFertile.fertileStart);
                  setView({ year: d.getFullYear(), month: d.getMonth() });
                  setSelected(upcomingFertile.fertileStart);
                }}
              />
            ) : null}
            {upcomingFertile ? (
              <UpcomingRow
                color={c.violet}
                icon="ellipse"
                label="Ovulation"
                value={formatShort(upcomingFertile.ovulation)}
                last
                onPress={() => {
                  const d = fromKey(upcomingFertile.ovulation);
                  setView({ year: d.getFullYear(), month: d.getMonth() });
                  setSelected(upcomingFertile.ovulation);
                }}
              />
            ) : null}
          </Card>
          <Text className={`text-xs px-2 leading-4 ${tw.muted}`}>
            Predictions are estimates based on {model.learnedFromHistory ? 'your logged cycles' : 'your cycle settings'} and
            shouldn't be used as contraception.
          </Text>
        </>
      ) : null}
    </Screen>
  );
}

function UpcomingRow({
  color,
  icon,
  label,
  value,
  onPress,
  last,
}: {
  color: string;
  icon: 'water' | 'leaf' | 'ellipse';
  label: string;
  value: string;
  onPress: () => void;
  last?: boolean;
}) {
  const c = useColors();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" className={`flex-row items-center py-3 active:opacity-60 ${last ? '' : `border-b ${tw.border}`}`}>
      <View className="w-8 h-8 rounded-full items-center justify-center mr-3" style={{ backgroundColor: `${color}22` }}>
        <Icon name={icon} size={16} color={color} />
      </View>
      <Text className={`flex-1 text-[15px] font-semibold ${tw.ink}`}>{label}</Text>
      <Text className={`text-sm font-semibold mr-1 ${tw.muted}`}>{value}</Text>
      <Icon name="chevron-forward" size={14} color={c.muted} />
    </Pressable>
  );
}
