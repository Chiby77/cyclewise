import React, { useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Screen, Footer, Button, Stepper, Card, ListRow, Notice } from '@/components/ui';
import { MiniCalendar } from '@/components/DatePickerSheet';
import { Mascot } from '@/components/Mascot';
import { Icon, type IconName } from '@/components/Icon';
import { useAuth } from '@/context/AuthContext';
import { useHealth } from '@/context/HealthContext';
import { useColors } from '@/context/ThemeContext';
import { tw } from '@/theme/tw';
import { Goal } from '@/db/sqlite';
import { addDaysKey, formatMedium, fromKey } from '@/lib/dates';
import { lmpFromDueDate } from '@/lib/cycleEngine';
import { requestNotificationPermissions, getReminderSettings, saveReminderSettings, syncDailyReminders } from '@/services/notifications';

const GOAL_OPTIONS: { id: Goal; icon: IconName; title: string; body: string }[] = [
  { id: 'Track My Cycle', icon: 'water-outline', title: 'Track my period', body: 'Know when your period is coming and understand your body.' },
  { id: 'Try to conceive', icon: 'heart-outline', title: 'Get pregnant', body: 'Find your most fertile days and ovulation.' },
  { id: 'Track My Pregnancy', icon: 'body-outline', title: "I'm pregnant", body: 'Follow your baby’s growth week by week.' },
];

type Step = 'goal' | 'date' | 'lengths' | 'finish';

export function OnboardingScreen() {
  const c = useColors();
  const { userName } = useAuth();
  const { today, updateProfile, setPeriodDates, profile } = useHealth();

  const [step, setStep] = useState<Step>('goal');
  const [goal, setGoal] = useState<Goal>('Track My Cycle');
  const [date, setDate] = useState<string | null>(null);
  const [dateIsDue, setDateIsDue] = useState(false);
  const [unknownDate, setUnknownDate] = useState(false);
  const [periodLength, setPeriodLength] = useState(profile.period_length || 5);
  const [cycleLength, setCycleLength] = useState(profile.cycle_length || 28);
  const [reminders, setReminders] = useState(true);
  const [saving, setSaving] = useState(false);
  const [view, setView] = useState(() => {
    const d = fromKey(today);
    return { year: d.getFullYear(), month: d.getMonth() };
  });

  const pregnant = goal === 'Track My Pregnancy';
  const steps: Step[] = pregnant ? ['goal', 'date', 'finish'] : ['goal', 'date', 'lengths', 'finish'];
  const index = steps.indexOf(step);
  const next = () => setStep(steps[Math.min(steps.length - 1, index + 1)]);
  const back = () => setStep(steps[Math.max(0, index - 1)]);

  const finish = async () => {
    setSaving(true);
    try {
      if (reminders) {
        const granted = await requestNotificationPermissions();
        if (granted) {
          const settings = await getReminderSettings();
          await saveReminderSettings(settings);
          await syncDailyReminders(settings);
        }
      }
      if (!pregnant && date && !unknownDate) {
        const days: string[] = [];
        for (let i = 0; i < periodLength; i++) {
          const d = addDaysKey(date, i);
          if (d <= today) days.push(d);
        }
        setPeriodDates(days);
      }
      updateProfile({
        goal,
        period_length: periodLength,
        cycle_length: cycleLength,
        pregnancy_lmp: pregnant && date ? (dateIsDue ? lmpFromDueDate(date) : date) : null,
        onboarded: true,
      });
    } finally {
      setSaving(false);
    }
  };

  const canContinue = step !== 'date' || unknownDate || Boolean(date);

  return (
    <Screen
      footer={
        <Footer>
          <View className="flex-row gap-3">
            {index > 0 ? <Button title="Back" variant="ghost" onPress={back} /> : null}
            {step === 'finish' ? (
              <Button title="Start using CycleWise" onPress={finish} loading={saving} className="flex-1" />
            ) : (
              <Button title="Continue" onPress={next} disabled={!canContinue} className="flex-1" />
            )}
          </View>
        </Footer>
      }
    >
      <SafeAreaView edges={['top']}>
        <View className="flex-row gap-1.5 pt-3 pb-5">
          {steps.map((s, i) => (
            <View key={s} className="flex-1 h-1.5 rounded-full" style={{ backgroundColor: i <= index ? c.rose : c.surface2 }} />
          ))}
        </View>
      </SafeAreaView>

      {step === 'goal' ? (
        <>
          <Mascot />
          <Text className={`text-3xl font-black mt-4 ${tw.ink}`}>
            Welcome{userName ? `, ${userName.split(' ')[0]}` : ''}!
          </Text>
          <Text className={`text-base mt-2 mb-5 ${tw.muted}`}>What would you like CycleWise to help with?</Text>
          {GOAL_OPTIONS.map((g) => {
            const active = goal === g.id;
            return (
              <Pressable
                key={g.id}
                onPress={() => setGoal(g.id)}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
                className={`flex-row items-center p-4 mb-3 rounded-3xl border-2 ${
                  active ? 'border-rose dark:border-rose-night bg-rose-soft dark:bg-rose-night-soft' : `${tw.surface} ${tw.border}`
                }`}
              >
                <View className={`w-12 h-12 rounded-2xl items-center justify-center mr-4 ${active ? tw.roseBg : tw.surface2}`}>
                  <Icon name={g.icon} size={22} color={active ? '#FFFFFF' : c.rose} />
                </View>
                <View className="flex-1">
                  <Text className={`text-base font-extrabold ${tw.ink}`}>{g.title}</Text>
                  <Text className={`text-sm mt-0.5 ${tw.muted}`}>{g.body}</Text>
                </View>
              </Pressable>
            );
          })}
        </>
      ) : null}

      {step === 'date' ? (
        <>
          <Text className={`text-2xl font-black ${tw.ink}`}>
            {pregnant ? (dateIsDue ? 'When is your due date?' : 'When did your last period start?') : 'When did your last period start?'}
          </Text>
          <Text className={`text-base mt-2 mb-4 ${tw.muted}`}>
            {pregnant
              ? 'We use this to work out how many weeks along you are.'
              : 'This lets us predict your next period and fertile window straight away.'}
          </Text>
          {!unknownDate ? (
            <Card>
              <MiniCalendar
                value={date}
                onSelect={setDate}
                view={view}
                onViewChange={setView}
                maxDate={pregnant && dateIsDue ? addDaysKey(today, 300) : today}
                minDate={pregnant && dateIsDue ? today : addDaysKey(today, pregnant ? -300 : -120)}
              />
              {date ? <Text className={`text-sm font-bold text-center mt-2 ${tw.rose}`}>{formatMedium(date)}</Text> : null}
            </Card>
          ) : (
            <Notice icon="information-circle-outline">
              No problem — log your period when it starts and predictions will appear from then on.
            </Notice>
          )}
          {pregnant ? (
            <Button
              title={dateIsDue ? 'I know my last period date instead' : 'I know my due date instead'}
              variant="ghost"
              size="sm"
              onPress={() => {
                setDateIsDue((v) => !v);
                setDate(null);
              }}
            />
          ) : (
            <Button
              title={unknownDate ? 'Pick a date instead' : "I don't remember"}
              variant="ghost"
              size="sm"
              onPress={() => {
                setUnknownDate((v) => !v);
                setDate(null);
              }}
            />
          )}
        </>
      ) : null}

      {step === 'lengths' ? (
        <>
          <Text className={`text-2xl font-black ${tw.ink}`}>About your cycle</Text>
          <Text className={`text-base mt-2 mb-4 ${tw.muted}`}>
            Not sure? Keep the usual values — CycleWise learns your real pattern as you log.
          </Text>
          <Card className="py-1">
            <Stepper label="Period usually lasts" value={periodLength} unit="days" min={1} max={15} onChange={setPeriodLength} />
            <Stepper
              label="Cycle length"
              description="From the first day of one period to the next"
              value={cycleLength}
              unit="days"
              min={18}
              max={60}
              onChange={setCycleLength}
            />
          </Card>
        </>
      ) : null}

      {step === 'finish' ? (
        <>
          <Text className={`text-2xl font-black ${tw.ink}`}>You're all set</Text>
          <Text className={`text-base mt-2 mb-4 ${tw.muted}`}>A couple of things before you start:</Text>
          <Card className="py-1">
            <ListRow
              icon="notifications-outline"
              label="Turn on reminders"
              description={pregnant ? 'Daily check-ins you can change anytime' : 'Before your period and fertile window'}
              toggle={{ value: reminders, onChange: setReminders }}
              last
            />
          </Card>
          <Card className="flex-row">
            <Icon name="shield-checkmark-outline" size={22} color={c.teal} style={{ marginRight: 12 }} />
            <Text className={`flex-1 text-sm leading-5 ${tw.ink}`}>
              Your health data is stored on your phone and, if you have an account, in your private backup. It's never sold
              or shared. You can turn on App Lock or delete everything at any time.
            </Text>
          </Card>
          <Card className="flex-row">
            <Icon name="medkit-outline" size={22} color={c.amber} style={{ marginRight: 12 }} />
            <Text className={`flex-1 text-sm leading-5 ${tw.ink}`}>
              CycleWise gives estimates, not medical advice, and it isn't a contraceptive. Talk to a healthcare professional
              about anything that worries you.
            </Text>
          </Card>
        </>
      ) : null}
    </Screen>
  );
}
