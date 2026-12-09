import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, Pressable, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { Screen, Card, Button, IconButton, SectionTitle, Notice, ProgressBar, Badge } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { CycleRing } from '@/components/CycleRing';
import { DayCell } from '@/components/DayCell';
import { StatCard, MetricSheet } from '@/components/StatCard';
import { PadReminderModal } from '@/components/PadReminderModal';
import type { AppNavigationProp } from '@/navigation/types';
import { useAuth } from '@/context/AuthContext';
import { useHealth } from '@/context/HealthContext';
import { useColors } from '@/context/ThemeContext';
import { tw } from '@/theme/tw';
import { addDaysKey, dayOfMonth, diffDays, formatLong, formatShort, pluralDays, startOfWeekKey, weekdayShort } from '@/lib/dates';
import { PHASE_INFO } from '@/lib/cycleEngine';
import { isLogEmpty } from '@/db/sqlite';
import { toDisplay, unitSpec } from '@/lib/units';
import { ICON_FOR_LABEL } from '@/constants/logOptions';
import { getPadReminderConfig, logProductChange, type PadReminderConfig } from '@/services/padReminderService';

function greeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

export function HomeScreen() {
  const navigation = useNavigation<AppNavigationProp>();
  const { userName } = useAuth();
  const c = useColors();
  const { today, profile, model, status, dayInfo, getLog, saveLog, isPregnancyMode, logPeriodStart, periodDates, setPeriodDates } = useHealth();
  const todayLog = getLog(today);
  const system = profile.measurement_system;
  const name = (profile.full_name || userName || '').split(' ')[0];
  const goal = profile.goal;

  // ---- Pad/tampon tracker ----
  const [padConfig, setPadConfig] = useState<PadReminderConfig | null>(null);
  const [padSheet, setPadSheet] = useState(false);
  const [waterSheet, setWaterSheet] = useState(false);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    getPadReminderConfig().then(setPadConfig);
  }, []);
  useFocusEffect(
    React.useCallback(() => {
      setTick((t) => t + 1); // refresh "x minutes ago" labels when returning to the tab
      const timer = setInterval(() => setTick((t) => t + 1), 60000);
      return () => clearInterval(timer);
    }, [])
  );
  const isHeavyFlow = todayLog.flow === 'Heavy' || todayLog.flow === 'Blood Clots';
  const wear = useMemo(() => {
    if (!padConfig?.lastChangedTimestamp) return null;
    const mins = Math.floor((Date.now() - padConfig.lastChangedTimestamp) / 60000);
    if (mins > 24 * 60) return null;
    const h = Math.floor(mins / 60);
    return { text: h ? `${h}h ${mins % 60}m ago` : `${mins}m ago`, hours: mins / 60 };
  }, [padConfig, tick]);

  // ---- Week strip ----
  const weekStart = startOfWeekKey(today, 1);
  const week = Array.from({ length: 7 }, (_, i) => addDaysKey(weekStart, i));

  // ---- Hero copy ----
  const hero = useMemo(() => {
    if (!status.hasData) {
      return { eyebrow: 'Welcome', big: 'Hi!', sub: 'Log your last period to see predictions' };
    }
    if (status.isOnPeriod) {
      return { eyebrow: 'Period', big: `Day ${status.periodDay}`, sub: `Cycle day ${status.cycleDay}` };
    }
    if (status.isLate) {
      return { eyebrow: 'Period late by', big: pluralDays(status.daysLate), sub: `Cycle day ${status.cycleDay}` };
    }
    if (status.isOvulationDay) {
      return { eyebrow: 'Ovulation', big: 'Today', sub: 'Highest chance of pregnancy' };
    }
    if (status.isFertile) {
      return {
        eyebrow: 'Fertile window',
        big: status.daysUntilOvulation && status.daysUntilOvulation > 0 ? `Day ${6 - status.daysUntilOvulation}` : 'Today',
        sub: `Ovulation in ${pluralDays(Math.max(0, status.daysUntilOvulation ?? 0))}`,
      };
    }
    if (goal === 'Try to conceive' && status.daysUntilFertile !== null && status.daysUntilFertile > 0) {
      return {
        eyebrow: 'Fertile window in',
        big: pluralDays(status.daysUntilFertile),
        sub: `Cycle day ${status.cycleDay} · Period in ${pluralDays(status.daysUntilPeriod ?? 0)}`,
      };
    }
    return {
      eyebrow: status.daysUntilPeriod === 0 ? 'Period expected' : 'Period in',
      big: status.daysUntilPeriod === 0 ? 'Today' : pluralDays(status.daysUntilPeriod ?? 0),
      sub: `Cycle day ${status.cycleDay} · ${status.pregnancyChance} chance of pregnancy`,
    };
  }, [status, goal]);

  const current = model.predictions[0];
  const ringProps = current
    ? {
        cycleLength: model.avgCycleLength,
        periodLength: model.periods[model.periods.length - 1]?.length ?? model.avgPeriodLength,
        fertileStartDay: diffDays(current.start, current.fertileStart) + 1,
        ovulationDay: diffDays(current.start, current.ovulation) + 1,
        todayDay: status.cycleDay,
      }
    : { cycleLength: model.avgCycleLength, periodLength: 0, fertileStartDay: null, ovulationDay: null, todayDay: null };

  const loggedItems = [
    ...(todayLog.flow ? [`${todayLog.flow} flow`] : []),
    ...todayLog.moods,
    ...todayLog.symptoms,
    ...todayLog.digestion,
    ...(todayLog.discharge ? [todayLog.discharge] : []),
    ...todayLog.physical_activity,
  ];
  const hasTodayLog = !isLogEmpty({ ...todayLog, water_ml: null, weight: null, temperature: null, sleep_minutes: null });

  const waterSpec = unitSpec(system, 'water');
  const waterStep = system === 'Imperial' ? 236.6 : 250;
  const water = todayLog.water_ml ?? 0;
  const waterGoal = profile.water_goal_ml || 2000;

  const phase = status.phase ? PHASE_INFO[status.phase] : null;

  const openLog = (date?: string) => navigation.navigate('SymptomsLog', date ? { date } : undefined);

  return (
    <Screen tabBarPadding>
      {/* Header */}
      <SafeAreaView edges={['top']}>
        <View className="flex-row items-center justify-between pt-2 pb-3">
          <View className="flex-1">
            <Text className={`text-sm font-semibold ${tw.muted}`}>{formatLong(today)}</Text>
            <Text className={`text-2xl font-extrabold ${tw.ink}`} numberOfLines={1}>
              {greeting()}
              {name ? `, ${name}` : ''}
            </Text>
          </View>
          <IconButton icon="sparkles" tone="rose" accessibilityLabel="Ask the AI assistant" onPress={() => navigation.navigate('AIHealthAssistant')} />
        </View>
      </SafeAreaView>

      {/* Hero */}
      {isPregnancyMode ? (
        <PregnancyHero onSetup={() => navigation.navigate('MainTabs', { screen: 'Profile' })} />
      ) : (
        <View className="rounded-4xl overflow-hidden mb-3">
          <LinearGradient colors={c.heroGradient} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={{ paddingVertical: 20, alignItems: 'center' }}>
            <Pressable onPress={() => navigation.navigate('CycleInfo')} accessibilityRole="button" accessibilityLabel={`${hero.eyebrow} ${hero.big}. ${hero.sub}. Open cycle details.`}>
              <CycleRing {...ringProps}>
                <View className="items-center px-8">
                  <Text className={`text-sm font-bold ${tw.rose}`}>{hero.eyebrow}</Text>
                  <Text className={`text-4xl font-black mt-0.5 ${tw.ink}`} numberOfLines={1} adjustsFontSizeToFit>
                    {hero.big}
                  </Text>
                  <Text className={`text-xs font-semibold text-center mt-1 ${tw.muted}`} numberOfLines={2}>
                    {hero.sub}
                  </Text>
                </View>
              </CycleRing>
            </Pressable>
            <View className="flex-row gap-3 mt-4 px-4">
              {!status.hasData ? (
                <Button title="Log my period" icon="water" size="sm" onPress={() => navigation.navigate('LogPeriod')} />
              ) : status.isOnPeriod && !model.periodDates.has(today) ? (
                <Button title="Still bleeding today" icon="water" size="sm" onPress={() => setPeriodDates([...periodDates, today])} />
              ) : status.isOnPeriod ? (
                <Button title="Edit period" icon="create-outline" size="sm" onPress={() => navigation.navigate('LogPeriod')} />
              ) : (
                <Button
                  title="Period started"
                  icon="water"
                  size="sm"
                  onPress={() =>
                    Alert.alert('Did your period start today?', 'We’ll mark today and update your predictions.', [
                      { text: 'Cancel', style: 'cancel' },
                      { text: 'Started earlier', onPress: () => navigation.navigate('LogPeriod') },
                      { text: 'Yes, today', onPress: () => logPeriodStart(today) },
                    ])
                  }
                />
              )}
              <Button title="Log symptoms" icon="add" size="sm" variant="secondary" onPress={() => openLog()} />
            </View>
          </LinearGradient>
        </View>
      )}

      {!isPregnancyMode && status.isLate && status.daysLate >= 3 ? (
        <Notice
          tone="amber"
          icon="alert-circle-outline"
          title={`Your period is ${pluralDays(status.daysLate)} late`}
          action="Log period"
          onAction={() => navigation.navigate('LogPeriod')}
        >
          Stress, travel, illness or changes in routine can delay a period. If you could be pregnant, a home test is most
          accurate from the first day of your missed period.
        </Notice>
      ) : null}

      {!isPregnancyMode && !status.hasData ? (
        <Notice icon="sparkles-outline" title="Predictions get smarter as you log">
          Log at least two periods and CycleWise will learn your own cycle length instead of using the 28-day default.
        </Notice>
      ) : null}

      {/* Week strip */}
      <Card className="py-3 px-2">
        <View className="flex-row justify-between">
          {week.map((d) => {
            const info = dayInfo(d);
            const log = getLog(d);
            return (
              <View key={d} className="items-center flex-1">
                <Text className={`text-[11px] font-bold mb-1 ${d === today ? tw.rose : tw.muted}`}>{weekdayShort(d).charAt(0)}</Text>
                <DayCell
                  label={String(dayOfMonth(d))}
                  kind={info.kind}
                  isToday={d === today}
                  hasLog={!isLogEmpty({ ...log, flow: null })}
                  disabled={d > today}
                  size={36}
                  onPress={() => openLog(d)}
                />
              </View>
            );
          })}
        </View>
      </Card>

      {/* Conceive helper */}
      {goal === 'Try to conceive' && status.hasData && status.fertileStart && status.ovulation ? (
        <Card className="flex-row items-center">
          <View className={`w-11 h-11 rounded-2xl items-center justify-center mr-3 ${tw.tealSoftBg}`}>
            <Icon name="heart" size={20} color={c.teal} />
          </View>
          <View className="flex-1">
            <Text className={`text-[15px] font-bold ${tw.ink}`}>Best days to try</Text>
            <Text className={`text-sm ${tw.muted}`}>
              {formatShort(status.fertileStart)} – {formatShort(status.ovulation)} · ovulation {formatShort(status.ovulation)}
            </Text>
          </View>
        </Card>
      ) : null}

      {/* Pad tracker */}
      {status.isOnPeriod && !isPregnancyMode ? (
        <Card>
          <View className="flex-row items-center justify-between">
            <View className="flex-row items-center flex-1">
              <View className={`w-11 h-11 rounded-2xl items-center justify-center mr-3 ${tw.roseSoftBg}`}>
                <Icon name="time-outline" size={20} color={c.rose} />
              </View>
              <View className="flex-1">
                <Text className={`text-[15px] font-bold ${tw.ink}`}>{padConfig?.productType ?? 'Pad'} last changed</Text>
                <Text className={`text-sm ${tw.muted}`}>{wear ? wear.text : 'Tap “Changed” after you change'}</Text>
              </View>
            </View>
            <IconButton icon="options-outline" accessibilityLabel="Change reminder settings" onPress={() => setPadSheet(true)} size={36} />
          </View>
          {padConfig?.productType === 'Tampon' && wear && wear.hours >= 6 ? (
            <View className="mt-3">
              <Notice tone="amber" icon="warning-outline">
                {wear.hours >= 8
                  ? 'You’ve passed the 8-hour limit. Please change your tampon now.'
                  : 'Getting close to the 8-hour limit — plan to change soon.'}
              </Notice>
            </View>
          ) : null}
          <Button
            title="Changed just now"
            icon="checkmark"
            size="sm"
            variant="secondary"
            className="mt-3"
            onPress={async () => setPadConfig(await logProductChange(padConfig?.productType, true, isHeavyFlow))}
          />
          <PadReminderModal
            visible={padSheet}
            onClose={() => setPadSheet(false)}
            isPeriodActive
            isHeavyFlow={isHeavyFlow}
            onSaved={setPadConfig}
          />
        </Card>
      ) : null}

      {/* Today */}
      <SectionTitle title="Today" action={hasTodayLog ? 'Edit' : undefined} onAction={() => openLog()} />
      <Card onPress={() => openLog()} accessibilityLabel="Open today's log">
        {hasTodayLog ? (
          <View className="flex-row flex-wrap">
            {loggedItems.slice(0, 10).map((item) => (
              <View key={item} className={`flex-row items-center px-3 py-1.5 rounded-full mr-2 mb-2 ${tw.surface2}`}>
                <Icon name={ICON_FOR_LABEL[item] ?? 'ellipse'} size={13} color={c.rose} style={{ marginRight: 5 }} />
                <Text className={`text-xs font-semibold ${tw.ink}`}>{item}</Text>
              </View>
            ))}
            {loggedItems.length > 10 ? <Badge label={`+${loggedItems.length - 10} more`} tone="muted" /> : null}
            {todayLog.note ? (
              <Text className={`text-sm w-full mt-1 ${tw.muted}`} numberOfLines={2}>
                “{todayLog.note}”
              </Text>
            ) : null}
          </View>
        ) : (
          <View className="flex-row items-center">
            <View className={`w-11 h-11 rounded-2xl items-center justify-center mr-3 ${tw.roseSoftBg}`}>
              <Icon name="create-outline" size={20} color={c.rose} />
            </View>
            <View className="flex-1">
              <Text className={`text-[15px] font-bold ${tw.ink}`}>How are you feeling?</Text>
              <Text className={`text-sm ${tw.muted}`}>Log mood, symptoms and more in a few taps</Text>
            </View>
            <Icon name="chevron-forward" size={18} color={c.muted} />
          </View>
        )}
      </Card>

      {/* Water */}
      <Card>
        <View className="flex-row items-center">
          <Pressable className="flex-1" onPress={() => setWaterSheet(true)} accessibilityRole="button" accessibilityLabel="Edit water intake">
            <View className="flex-row items-center mb-2">
              <Icon name="water" size={18} color={c.blue} style={{ marginRight: 6 }} />
              <Text className={`text-[15px] font-bold ${tw.ink}`}>Water</Text>
              <Text className={`text-sm ml-2 ${tw.muted}`}>
                {toDisplay(system, 'water', water)} / {toDisplay(system, 'water', waterGoal)} {waterSpec.unit}
              </Text>
            </View>
            <ProgressBar value={water / waterGoal} color={c.blue} />
          </Pressable>
          <Pressable
            onPress={() => saveLog(today, { water_ml: Math.round(water + waterStep) })}
            accessibilityRole="button"
            accessibilityLabel={`Add a glass of water`}
            className="ml-4 w-12 h-12 rounded-full items-center justify-center bg-blue-50 dark:bg-blue-950 active:opacity-70"
          >
            <Icon name="add" size={24} color={c.blue} />
          </Pressable>
        </View>
        <MetricSheet
          visible={waterSheet}
          onClose={() => setWaterSheet(false)}
          kind="water"
          value={todayLog.water_ml}
          system={system}
          onSave={(v) => saveLog(today, { water_ml: v })}
        />
      </Card>

      <View className="flex-row gap-2 mb-3">
        <StatCard kind="temperature" value={todayLog.temperature} system={system} onSave={(v) => saveLog(today, { temperature: v })} />
        <StatCard kind="weight" value={todayLog.weight} system={system} onSave={(v) => saveLog(today, { weight: v })} />
        <StatCard kind="sleep" value={todayLog.sleep_minutes} system={system} onSave={(v) => saveLog(today, { sleep_minutes: v })} />
      </View>

      {/* Phase insight */}
      {phase && !isPregnancyMode ? (
        <>
          <SectionTitle title="Your phase" action="Learn more" onAction={() => navigation.navigate('CycleInfo')} />
          <Card onPress={() => navigation.navigate('CycleInfo')} accessibilityLabel={`${phase.label}. Open cycle details.`}>
            <View className="flex-row items-center mb-2">
              <Badge label={phase.label} tone={status.phase === 'fertile' ? 'teal' : status.phase === 'ovulation' ? 'violet' : 'rose'} />
            </View>
            <Text className={`text-sm leading-5 ${tw.ink}`}>{phase.description}</Text>
            <View className="flex-row items-start mt-3">
              <Icon name="bulb-outline" size={16} color={c.amber} style={{ marginRight: 6, marginTop: 2 }} />
              <Text className={`text-sm flex-1 leading-5 ${tw.muted}`}>{phase.tips[0]}</Text>
            </View>
          </Card>
        </>
      ) : null}

      <Card onPress={() => navigation.navigate('AIHealthAssistant')} accessibilityLabel="Ask the AI assistant" className="flex-row items-center">
        <View className={`w-11 h-11 rounded-2xl items-center justify-center mr-3 ${tw.violetSoftBg}`}>
          <Icon name="sparkles" size={20} color={c.violet} />
        </View>
        <View className="flex-1">
          <Text className={`text-[15px] font-bold ${tw.ink}`}>Ask CycleWise AI</Text>
          <Text className={`text-sm ${tw.muted}`}>Questions about your cycle, symptoms or wellbeing</Text>
        </View>
        <Icon name="chevron-forward" size={18} color={c.muted} />
      </Card>
    </Screen>
  );
}

function PregnancyHero({ onSetup }: { onSetup: () => void }) {
  const { pregnancy } = useHealth();
  const c = useColors();
  if (!pregnancy) {
    return (
      <Card>
        <Text className={`text-lg font-extrabold ${tw.ink}`}>Set up pregnancy tracking</Text>
        <Text className={`text-sm mt-1 mb-3 ${tw.muted}`}>
          Add the first day of your last period or your due date to see your week-by-week progress.
        </Text>
        <Button title="Add pregnancy details" size="sm" onPress={onSetup} />
      </Card>
    );
  }
  return (
    <View className="rounded-4xl overflow-hidden mb-3">
      <LinearGradient colors={c.heroGradient} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={{ padding: 20 }}>
        <Text className={`text-sm font-bold ${tw.rose}`}>Trimester {pregnancy.trimester}</Text>
        <Text className={`text-4xl font-black mt-1 ${tw.ink}`}>
          {pregnancy.weeks}w {pregnancy.days}d
        </Text>
        <Text className={`text-sm font-semibold mt-1 ${tw.muted}`}>
          Due {formatShort(pregnancy.dueDate)} · {pluralDays(pregnancy.daysToGo)} to go
        </Text>
        <ProgressBar value={pregnancy.progress} color={c.rose} className="mt-4" />
        {pregnancy.size ? (
          <View className={`flex-row items-center mt-4 p-3 rounded-2xl ${tw.surface}`}>
            <Text style={{ fontSize: 30, marginRight: 12 }}>{pregnancy.size.emoji}</Text>
            <View className="flex-1">
              <Text className={`text-[15px] font-bold ${tw.ink}`}>About the size of a {pregnancy.size.comparison}</Text>
              <Text className={`text-xs ${tw.muted}`}>
                ~{pregnancy.size.length} · ~{pregnancy.size.weight}
              </Text>
            </View>
          </View>
        ) : null}
        <Text className={`text-[11px] mt-3 ${tw.muted}`}>Estimates only — your midwife or doctor will confirm dates by scan.</Text>
      </LinearGradient>
    </View>
  );
}
