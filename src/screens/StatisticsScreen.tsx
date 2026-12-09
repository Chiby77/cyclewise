import React, { useMemo, useState } from 'react';
import { View, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Screen, Card, SectionTitle, EmptyState, Segmented, Button, LegendDot } from '@/components/ui';
import { BarChart, FrequencyList, LineChart } from '@/components/Charts';
import type { AppNavigationProp } from '@/navigation/types';
import { useHealth } from '@/context/HealthContext';
import { useColors } from '@/context/ThemeContext';
import { tw } from '@/theme/tw';
import { addDaysKey, diffDays, formatShort, fromKey } from '@/lib/dates';
import { toDisplay, unitSpec } from '@/lib/units';

type Range = '3M' | '6M' | '1Y';
const RANGE_DAYS: Record<Range, number> = { '3M': 90, '6M': 182, '1Y': 365 };

function countLabels(lists: string[][], exclude: Set<string> = new Set()) {
  const counts = new Map<string, number>();
  lists.forEach((list) =>
    list.forEach((l) => {
      if (!exclude.has(l)) counts.set(l, (counts.get(l) ?? 0) + 1);
    })
  );
  return Array.from(counts.entries())
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count);
}

const NOT_SYMPTOMS = new Set(['Everything is fine']);

export function StatisticsScreen() {
  const navigation = useNavigation<AppNavigationProp>();
  const c = useColors();
  const { model, logs, today, dayInfo, profile } = useHealth();
  const [range, setRange] = useState<Range>('6M');
  const since = addDaysKey(today, -RANGE_DAYS[range]);
  const system = profile.measurement_system;

  const recentLogs = useMemo(() => logs.filter((l) => l.log_date >= since && l.log_date <= today), [logs, since, today]);

  const completed = model.cycles.filter((cy) => cy.length !== null);
  const history = [...model.cycles].reverse().slice(0, 8);
  const maxLen = Math.max(model.avgCycleLength, ...history.map((cy) => cy.length ?? diffDays(cy.start, today) + 1));

  const symptomStats = useMemo(() => {
    const period: string[][] = [];
    const pms: string[][] = [];
    const all: string[][] = [];
    recentLogs.forEach((l) => {
      const list = [...l.symptoms, ...l.digestion];
      if (!list.length) return;
      all.push(list);
      const info = dayInfo(l.log_date);
      if (info.isLoggedPeriod) period.push(list);
      // Days in the week before the next logged period count as "PMS days".
      const nextStart = model.periods.find((p) => p.start > l.log_date)?.start;
      if (nextStart && diffDays(l.log_date, nextStart) <= 7 && !info.isLoggedPeriod) pms.push(list);
    });
    return {
      all: countLabels(all, NOT_SYMPTOMS).slice(0, 6),
      period: countLabels(period, NOT_SYMPTOMS).slice(0, 4),
      pms: countLabels(pms, NOT_SYMPTOMS).slice(0, 4),
      days: all.length,
    };
  }, [recentLogs, dayInfo, model.periods]);

  const moods = useMemo(() => countLabels(recentLogs.map((l) => l.moods)).slice(0, 5), [recentLogs]);

  // Basal temperature for the current cycle, with predicted ovulation marked.
  const current = model.predictions[0];
  const tempPoints = useMemo(() => {
    if (!model.currentCycleStart) return [];
    return logs
      .filter((l) => l.temperature != null && l.log_date >= model.currentCycleStart!)
      .map((l) => ({
        x: diffDays(model.currentCycleStart!, l.log_date) + 1,
        y: toDisplay(system, 'temperature', l.temperature) as number,
        label: `Day ${diffDays(model.currentCycleStart!, l.log_date) + 1}`,
      }));
  }, [logs, model.currentCycleStart, system]);

  const weightPoints = useMemo(
    () =>
      recentLogs
        .filter((l) => l.weight != null)
        .map((l) => ({ x: fromKey(l.log_date).getTime() / 86400000, y: toDisplay(system, 'weight', l.weight) as number, label: formatShort(l.log_date) })),
    [recentLogs, system]
  );

  const sleepAvg = useMemo(() => {
    const s = recentLogs.filter((l) => l.sleep_minutes != null).map((l) => l.sleep_minutes as number);
    return s.length ? s.reduce((a, b) => a + b, 0) / s.length / 60 : null;
  }, [recentLogs]);

  if (!model.hasData && logs.length === 0) {
    return (
      <Screen tabBarPadding>
        <SafeAreaView edges={['top']}>
          <Text className={`text-2xl font-extrabold pt-2 pb-3 ${tw.ink}`}>Insights</Text>
        </SafeAreaView>
        <Card>
          <EmptyState
            icon="stats-chart-outline"
            title="Your insights will appear here"
            body="Log your periods and how you feel. After a cycle or two you'll see your averages, patterns and trends."
            action="Log my period"
            onAction={() => navigation.navigate('LogPeriod')}
          />
        </Card>
      </Screen>
    );
  }

  const regularityText = {
    regular: 'Regular',
    'somewhat irregular': 'Slightly irregular',
    irregular: 'Irregular',
    unknown: 'Need 3+ cycles',
  }[model.regularity];

  return (
    <Screen tabBarPadding>
      <SafeAreaView edges={['top']}>
        <Text className={`text-2xl font-extrabold pt-2 pb-3 ${tw.ink}`}>Insights</Text>
      </SafeAreaView>

      <View className="flex-row gap-3 mb-3">
        <Tile label="Avg. cycle" value={`${model.avgCycleLength}`} unit="days" sub={model.learnedFromHistory ? `${completed.length} cycle${completed.length === 1 ? '' : 's'} logged` : 'From your settings'} />
        <Tile label="Avg. period" value={`${model.avgPeriodLength}`} unit="days" sub={`${model.periods.length} period${model.periods.length === 1 ? '' : 's'} logged`} />
      </View>
      <View className="flex-row gap-3 mb-3">
        <Tile
          label="Cycle variation"
          value={model.shortestCycle !== null ? `${model.shortestCycle}–${model.longestCycle}` : '—'}
          unit={model.shortestCycle !== null ? 'days' : ''}
          sub={regularityText}
        />
        <Tile label="Avg. sleep" value={sleepAvg !== null ? sleepAvg.toFixed(1) : '—'} unit={sleepAvg !== null ? 'h' : ''} sub={`Last ${range === '1Y' ? 'year' : range === '6M' ? '6 months' : '3 months'}`} />
      </View>

      {model.regularity === 'irregular' ? (
        <Card className="flex-row">
          <Text className={`text-sm leading-5 flex-1 ${tw.ink}`}>
            Your cycles vary by more than two weeks. That can be normal, especially in teens, after stopping birth control or
            around perimenopause — but if it's new for you, it's worth mentioning to a doctor. The doctor report can help.
          </Text>
        </Card>
      ) : null}

      <SectionTitle title="Cycle history" />
      <Card>
        {history.map((cy, i) => {
          const len = cy.length ?? diffDays(cy.start, today) + 1;
          const ovDay = diffDays(cy.start, cy.ovulation) + 1;
          return (
            <View key={cy.start} className={i ? 'mt-4' : ''}>
              <View className="flex-row justify-between mb-1.5">
                <Text className={`text-sm font-bold ${tw.ink}`}>
                  {formatShort(cy.start)} – {cy.length !== null ? formatShort(addDaysKey(cy.start, cy.length - 1)) : 'now'}
                </Text>
                <Text className={`text-sm font-semibold ${tw.muted}`}>
                  {cy.length !== null ? `${cy.length} days` : `Day ${len} · in progress`}
                </Text>
              </View>
              <View className={`h-3.5 rounded-full overflow-hidden ${tw.surface2}`} style={{ width: `${(len / maxLen) * 100}%` }}>
                <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${(cy.periodLength / len) * 100}%`, backgroundColor: c.rose, borderRadius: 8 }} />
                {ovDay <= len ? (
                  <View style={{ position: 'absolute', top: 2, width: 10, height: 10, borderRadius: 5, left: `${((ovDay - 0.5) / len) * 100}%`, marginLeft: -5, backgroundColor: c.violet }} />
                ) : null}
              </View>
              <Text className={`text-xs mt-1 ${tw.muted}`}>{cy.periodLength}-day period</Text>
            </View>
          );
        })}
        <View className="flex-row flex-wrap mt-4">
          <LegendDot color={c.rose} label="Period" />
          <LegendDot color={c.violet} label="Est. ovulation" />
        </View>
      </Card>

      {completed.length >= 2 ? (
        <>
          <SectionTitle title="Cycle length" />
          <Card>
            <BarChart
              bars={completed.slice(-8).map((cy) => ({ label: formatShort(cy.start).split(' ')[1], value: cy.length as number }))}
              color={c.rose}
              average={model.avgCycleLength}
            />
            <Text className={`text-xs mt-2 ${tw.muted}`}>Dashed line: your average of {model.avgCycleLength} days.</Text>
          </Card>
        </>
      ) : null}

      <View className="flex-row items-center justify-between mt-3 mb-2">
        <Text className={`text-xs font-extrabold uppercase tracking-wider px-1 ${tw.muted}`}>Patterns</Text>
        <View style={{ width: 170 }}>
          <Segmented options={['3M', '6M', '1Y'] as const} value={range} onChange={setRange} />
        </View>
      </View>

      <Card>
        <Text className={`text-base font-extrabold mb-3 ${tw.ink}`}>Most common symptoms</Text>
        {symptomStats.all.length ? (
          <FrequencyList items={symptomStats.all} color={c.rose} total={symptomStats.days} />
        ) : (
          <Text className={`text-sm ${tw.muted}`}>No symptoms logged in this period.</Text>
        )}
        {symptomStats.period.length ? (
          <>
            <Text className={`text-sm font-bold mt-4 mb-2 ${tw.ink}`}>During your period</Text>
            <Text className={`text-sm ${tw.muted}`}>{symptomStats.period.map((s) => s.label).join(' · ')}</Text>
          </>
        ) : null}
        {symptomStats.pms.length ? (
          <>
            <Text className={`text-sm font-bold mt-4 mb-2 ${tw.ink}`}>In the week before your period</Text>
            <Text className={`text-sm ${tw.muted}`}>{symptomStats.pms.map((s) => s.label).join(' · ')}</Text>
          </>
        ) : null}
      </Card>

      {moods.length ? (
        <Card>
          <Text className={`text-base font-extrabold mb-3 ${tw.ink}`}>Moods</Text>
          <FrequencyList items={moods} color={c.violet} total={recentLogs.filter((l) => l.moods.length).length} />
        </Card>
      ) : null}

      <Card>
        <Text className={`text-base font-extrabold ${tw.ink}`}>Temperature this cycle</Text>
        <Text className={`text-xs mb-3 ${tw.muted}`}>
          A sustained rise of about {system === 'Imperial' ? '0.4–0.8 °F' : '0.2–0.5 °C'} usually follows ovulation.
        </Text>
        {tempPoints.length >= 2 ? (
          <LineChart
            points={tempPoints}
            color={c.amber}
            decimals={system === 'Imperial' ? 1 : 2}
            marker={current ? { x: diffDays(current.start, current.ovulation) + 1, color: c.violet } : undefined}
          />
        ) : (
          <View className="py-4 items-center">
            <Text className={`text-sm text-center ${tw.muted}`}>Log your temperature on 2+ mornings to see your chart.</Text>
            <Button title="Log temperature" size="sm" variant="secondary" className="mt-3" onPress={() => navigation.navigate('SymptomsLog')} />
          </View>
        )}
      </Card>

      {weightPoints.length >= 2 ? (
        <Card>
          <Text className={`text-base font-extrabold mb-3 ${tw.ink}`}>Weight ({unitSpec(system, 'weight').unit})</Text>
          <LineChart points={weightPoints} color={c.teal} />
        </Card>
      ) : null}

      <Button title="Create a report for my doctor" icon="document-text-outline" variant="outline" onPress={() => navigation.navigate('ExportReport')} className="mt-2" />
    </Screen>
  );
}

function Tile({ label, value, unit, sub }: { label: string; value: string; unit: string; sub: string }) {
  return (
    <View className={`flex-1 ${tw.card} p-4`}>
      <Text className={`text-xs font-bold ${tw.muted}`}>{label}</Text>
      <Text className={`text-2xl font-black mt-1 ${tw.ink}`}>
        {value}
        {unit ? <Text className={`text-sm font-semibold ${tw.muted}`}> {unit}</Text> : null}
      </Text>
      <Text className={`text-xs mt-0.5 ${tw.muted}`} numberOfLines={1}>
        {sub}
      </Text>
    </View>
  );
}
