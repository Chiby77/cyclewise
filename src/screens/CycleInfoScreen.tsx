import React, { useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Screen, Header, Card, SectionTitle, EmptyState, Badge, Notice } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { LineChart } from '@/components/Charts';
import type { AppNavigationProp } from '@/navigation/types';
import { useHealth } from '@/context/HealthContext';
import { useColors } from '@/context/ThemeContext';
import { tw } from '@/theme/tw';
import { addDaysKey, diffDays, formatShort } from '@/lib/dates';
import { PHASE_INFO, Phase, getDayInfo } from '@/lib/cycleEngine';

const CHANCE_VALUE = { 'Very low': 0, Low: 1, Medium: 2, High: 3 } as const;
const CHANCE_LABEL = ['Very low', 'Low', 'Medium', 'High'];
const PHASE_ORDER: Phase[] = ['menstrual', 'follicular', 'fertile', 'ovulation', 'luteal'];

export function CycleInfoScreen() {
  const navigation = useNavigation<AppNavigationProp>();
  const c = useColors();
  const { model, status, today } = useHealth();
  const [openPhase, setOpenPhase] = useState<Phase | null>(status.phase);
  const current = model.predictions[0];

  if (!model.hasData || !current) {
    return (
      <Screen header={<Header title="Your cycle" />}>
        <Card>
          <EmptyState
            icon="water-outline"
            title="No cycle data yet"
            body="Log your last period and CycleWise will show your phases, fertile window and what to expect."
            action="Log my period"
            onAction={() => navigation.navigate('LogPeriod')}
          />
        </Card>
      </Screen>
    );
  }

  const L = model.avgCycleLength;
  const periodLen = model.periods[model.periods.length - 1].length;
  const fertileStartDay = diffDays(current.start, current.fertileStart) + 1;
  const ovDay = diffDays(current.start, current.ovulation) + 1;
  const todayDay = Math.min(status.cycleDay ?? 1, L);

  const allSegments: { phase: Phase; from: number; to: number; color: string }[] = [
    { phase: 'menstrual', from: 1, to: periodLen, color: c.rose },
    { phase: 'follicular', from: periodLen + 1, to: fertileStartDay - 1, color: c.roseSoft },
    { phase: 'fertile', from: fertileStartDay, to: ovDay - 1, color: c.teal },
    { phase: 'ovulation', from: ovDay, to: ovDay, color: c.violet },
    { phase: 'luteal', from: ovDay + 1, to: L, color: c.surface2 },
  ];
  const segments = allSegments.filter((s) => s.to >= s.from);

  const chancePoints = Array.from({ length: L }, (_, i) => {
    const date = addDaysKey(current.start, i);
    const info = getDayInfo({ ...model, periodDates: new Set() }, date, addDaysKey(current.start, -1));
    return { x: i + 1, y: CHANCE_VALUE[info.pregnancyChance], label: `Day ${i + 1}` };
  });

  const phase = status.phase ? PHASE_INFO[status.phase] : null;

  const keyDates = [
    { icon: 'water' as const, color: c.rose, label: 'Cycle started', value: formatShort(current.start) },
    { icon: 'leaf' as const, color: c.teal, label: 'Fertile window', value: `${formatShort(current.fertileStart)} – ${formatShort(current.fertileEnd)}` },
    { icon: 'ellipse' as const, color: c.violet, label: 'Est. ovulation', value: formatShort(current.ovulation) },
    {
      icon: 'calendar' as const,
      color: c.rose,
      label: status.isLate ? 'Period expected' : 'Next period',
      value: status.isLate ? `${status.daysLate} day${status.daysLate === 1 ? '' : 's'} late` : formatShort(model.nextPeriodStart!),
    },
  ];

  return (
    <Screen header={<Header title="Your cycle" subtitle={`Day ${status.cycleDay} of about ${L}`} />}>
      {phase ? (
        <Card>
          <Badge label={`Today · ${phase.label}`} tone={status.phase === 'fertile' ? 'teal' : status.phase === 'ovulation' ? 'violet' : 'rose'} />
          <Text className={`text-[15px] leading-6 mt-3 ${tw.ink}`}>{phase.description}</Text>
          {phase.tips.map((t) => (
            <View key={t} className="flex-row mt-2.5">
              <Icon name="checkmark-circle" size={16} color={c.teal} style={{ marginRight: 8, marginTop: 2 }} />
              <Text className={`text-sm flex-1 leading-5 ${tw.ink}`}>{t}</Text>
            </View>
          ))}
        </Card>
      ) : null}

      <SectionTitle title="This cycle" />
      <Card>
        <View className="flex-row h-5 rounded-full overflow-hidden">
          {segments.map((s) => (
            <View key={s.phase} style={{ flex: s.to - s.from + 1, backgroundColor: s.color }} />
          ))}
        </View>
        <View style={{ position: 'relative', height: 22 }}>
          <View style={{ position: 'absolute', left: `${((todayDay - 0.5) / L) * 100}%`, marginLeft: -9, top: 2, alignItems: 'center' }}>
            <Icon name="caret-up" size={18} color={c.ink} />
          </View>
        </View>
        <View className="flex-row justify-between">
          <Text className={`text-xs ${tw.muted}`}>Day 1</Text>
          <Text className={`text-xs font-bold ${tw.ink}`}>Today · day {status.cycleDay}</Text>
          <Text className={`text-xs ${tw.muted}`}>Day {L}</Text>
        </View>

        <View className="mt-4">
          {keyDates.map((k, i) => (
            <View key={k.label} className={`flex-row items-center py-3 ${i < keyDates.length - 1 ? `border-b ${tw.border}` : ''}`}>
              <View className="w-8 h-8 rounded-full items-center justify-center mr-3" style={{ backgroundColor: `${k.color}22` }}>
                <Icon name={k.icon} size={15} color={k.color} />
              </View>
              <Text className={`flex-1 text-[15px] font-semibold ${tw.ink}`}>{k.label}</Text>
              <Text className={`text-sm font-semibold ${tw.muted}`}>{k.value}</Text>
            </View>
          ))}
        </View>
      </Card>

      <SectionTitle title="Chance of pregnancy by day" />
      <Card>
        <LineChart
          points={chancePoints}
          color={c.teal}
          height={140}
          yLabel={(v) => CHANCE_LABEL[Math.max(0, Math.min(3, Math.round(v)))] ?? ''}
          marker={{ x: todayDay, color: c.ink }}
        />
        <Text className={`text-xs mt-2 leading-4 ${tw.muted}`}>
          Dashed line marks today. Predictions are estimates and are not a form of contraception.
        </Text>
      </Card>

      <SectionTitle title="The phases explained" />
      <Card className="py-1">
        {PHASE_ORDER.map((p, i) => {
          const info = PHASE_INFO[p];
          const open = openPhase === p;
          return (
            <View key={p} className={i < PHASE_ORDER.length - 1 ? `border-b ${tw.border}` : ''}>
              <Pressable
                onPress={() => setOpenPhase(open ? null : p)}
                accessibilityRole="button"
                accessibilityState={{ expanded: open }}
                className="flex-row items-center py-3.5"
              >
                <Text className={`flex-1 text-[15px] font-bold ${tw.ink}`}>
                  {info.label}
                  {p === status.phase ? <Text className={`text-xs ${tw.rose}`}>  · now</Text> : null}
                </Text>
                <Icon name={open ? 'chevron-up' : 'chevron-down'} size={18} color={c.muted} />
              </Pressable>
              {open ? (
                <View className="pb-4">
                  <Text className={`text-sm leading-5 ${tw.ink}`}>{info.description}</Text>
                  {info.tips.map((t) => (
                    <Text key={t} className={`text-sm leading-5 mt-1.5 ${tw.muted}`}>
                      • {t}
                    </Text>
                  ))}
                </View>
              ) : null}
            </View>
          );
        })}
      </Card>

      <Notice tone="teal" icon="information-circle-outline">
        Based on {model.learnedFromHistory ? `your last ${Math.min(6, model.cycles.length - 1)} cycle(s)` : 'your cycle settings'}. Logging every
        period makes these dates more accurate. Today is {formatShort(today)}.
      </Notice>
    </Screen>
  );
}
