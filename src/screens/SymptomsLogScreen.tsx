import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, TextInput, Alert, Pressable } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { Screen, Header, Footer, Card, Button, Chip, Notice, IconButton } from '@/components/ui';
import { StatCard } from '@/components/StatCard';
import { Icon, type IconName } from '@/components/Icon';
import type { AppNavigationProp } from '@/navigation/types';
import { useHealth } from '@/context/HealthContext';
import { useColors } from '@/context/ThemeContext';
import { tw } from '@/theme/tw';
import { DailyLog } from '@/db/sqlite';
import { addDaysKey, formatLong, isValidKey } from '@/lib/dates';
import {
  ACTIVITY_OPTIONS,
  DIGESTION_OPTIONS,
  DISCHARGE_OPTIONS,
  EXCLUSIVE_OPTIONS,
  FLOW_OPTIONS,
  ListField,
  LogOption,
  MOOD_OPTIONS,
  OTHER_OPTIONS,
  OVULATION_TEST_OPTIONS,
  PREGNANCY_TEST_OPTIONS,
  SEX_OPTIONS,
  SYMPTOM_OPTIONS,
  WATCH_SYMPTOMS,
} from '@/constants/logOptions';

function Section({
  icon,
  title,
  subtitle,
  children,
  collapsible,
  defaultOpen = true,
  count,
}: {
  icon: IconName;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  collapsible?: boolean;
  defaultOpen?: boolean;
  count?: number;
}) {
  const c = useColors();
  const [open, setOpen] = useState(defaultOpen);
  const header = (
    <View className="flex-row items-center">
      <Icon name={icon} size={18} color={c.rose} style={{ marginRight: 8 }} />
      <Text className={`text-base font-extrabold flex-1 ${tw.ink}`}>{title}</Text>
      {count ? (
        <View className={`px-2 py-0.5 rounded-full mr-2 ${tw.roseSoftBg}`}>
          <Text className={`text-xs font-bold ${tw.rose}`}>{count}</Text>
        </View>
      ) : null}
      {collapsible ? <Icon name={open ? 'chevron-up' : 'chevron-down'} size={18} color={c.muted} /> : null}
    </View>
  );
  return (
    <Card>
      {collapsible ? (
        <Pressable onPress={() => setOpen((o) => !o)} accessibilityRole="button" accessibilityState={{ expanded: open }}>
          {header}
        </Pressable>
      ) : (
        header
      )}
      {subtitle && open ? <Text className={`text-xs mt-1 ${tw.muted}`}>{subtitle}</Text> : null}
      {open ? <View className="flex-row flex-wrap mt-3 -mb-2">{children}</View> : null}
    </Card>
  );
}

export function SymptomsLogScreen() {
  const navigation = useNavigation<AppNavigationProp>();
  const route = useRoute<any>();
  const { today, getLog, saveLog, profile, dayInfo } = useHealth();
  const c = useColors();

  const initialDate = isValidKey(route.params?.date) && route.params.date <= today ? route.params.date : today;
  const [date, setDate] = useState<string>(initialDate);
  const [draft, setDraft] = useState<DailyLog>(() => getLog(initialDate));
  const [dirty, setDirty] = useState(false);
  const saving = useRef(false);

  // Load the stored log whenever the date changes.
  useEffect(() => {
    setDraft(getLog(date));
    setDirty(false);
  }, [date]); // eslint-disable-line react-hooks/exhaustive-deps

  const update = (patch: Partial<DailyLog>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setDirty(true);
  };

  const toggleList = (field: ListField, label: string) => {
    const current = draft[field];
    let next: string[];
    if (current.includes(label)) next = current.filter((x) => x !== label);
    else if (EXCLUSIVE_OPTIONS.has(label)) next = [label];
    else next = [...current.filter((x) => !EXCLUSIVE_OPTIONS.has(x)), label];
    update({ [field]: next } as Partial<DailyLog>);
  };

  const persist = () => {
    if (!dirty) return;
    const { id: _id, user_id: _u, log_date: _d, is_dirty: _x, is_deleted: _y, updated_at: _z, ...fields } = draft;
    saveLog(date, { ...fields, note: fields.note?.trim() ? fields.note.trim() : null });
    setDirty(false);
  };

  const done = () => {
    saving.current = true;
    persist();
    navigation.goBack();
  };

  // Ask before throwing away edits.
  useEffect(() => {
    const unsub = navigation.addListener('beforeRemove', (e: any) => {
      if (!dirty || saving.current) return;
      e.preventDefault();
      Alert.alert('Save your changes?', 'You have unsaved changes for this day.', [
        { text: 'Discard', style: 'destructive', onPress: () => navigation.dispatch(e.data.action) },
        {
          text: 'Save',
          onPress: () => {
            persist();
            saving.current = true;
            navigation.dispatch(e.data.action);
          },
        },
      ]);
    });
    return unsub;
  }, [navigation, dirty, draft]); // eslint-disable-line react-hooks/exhaustive-deps

  const changeDay = (delta: number) => {
    persist();
    setDate((d) => addDaysKey(d, delta));
  };

  const info = dayInfo(date);
  const watch = useMemo(
    () => [draft.flow, draft.discharge, ...draft.symptoms].filter((x): x is string => !!x && WATCH_SYMPTOMS.has(x)),
    [draft]
  );

  const chips = (options: LogOption[], field: ListField, tone: 'rose' | 'teal' | 'violet' = 'rose') =>
    options.map((o) => (
      <Chip key={o.label} label={o.label} icon={o.icon} tone={tone} selected={draft[field].includes(o.label)} onPress={() => toggleList(field, o.label)} />
    ));

  const single = (options: LogOption[], value: string | null | undefined, onChange: (v: string | null) => void, tone: 'rose' | 'teal' | 'violet' = 'rose') =>
    options.map((o) => (
      <Chip key={o.label} label={o.label} icon={o.icon} tone={tone} selected={value === o.label} onPress={() => onChange(value === o.label ? null : o.label)} />
    ));

  const system = profile.measurement_system;
  const countOf = (...fields: ListField[]) => fields.reduce((n, f) => n + draft[f].length, 0);

  return (
    <Screen
      keyboard
      header={
        <Header
          title={date === today ? 'Today' : formatLong(date)}
          subtitle={info.cycleDay ? `Cycle day ${info.cycleDay}` : 'Daily log'}
          back="close"
          right={
            <IconButton icon="sparkles" tone="rose" accessibilityLabel="Ask the AI assistant" onPress={() => navigation.navigate('AIHealthAssistant')} size={36} />
          }
        />
      }
      footer={
        <Footer>
          <View className="flex-row items-center gap-3">
            <IconButton icon="chevron-back" accessibilityLabel="Previous day" onPress={() => changeDay(-1)} />
            <Button title={dirty ? 'Save' : 'Done'} icon="checkmark" onPress={done} className="flex-1" />
            <View style={{ opacity: date >= today ? 0.3 : 1 }}>
              <IconButton icon="chevron-forward" accessibilityLabel="Next day" onPress={() => date < today && changeDay(1)} />
            </View>
          </View>
        </Footer>
      }
    >
      <Section icon="water" title="Period flow" subtitle="Leave empty if you’re not bleeding.">
        {single(FLOW_OPTIONS, draft.flow, (v) => update({ flow: v }))}
      </Section>

      {watch.length ? (
        <Notice tone="amber" icon="medkit-outline">
          You logged {watch.join(', ').toLowerCase()}. If it keeps happening or comes with pain, fever or a bad smell, check in
          with a nurse or doctor.
        </Notice>
      ) : null}

      <Section icon="happy-outline" title="Mood" count={countOf('moods')}>
        {chips(MOOD_OPTIONS, 'moods')}
      </Section>

      <Section icon="body-outline" title="Symptoms" count={countOf('symptoms')}>
        {chips(SYMPTOM_OPTIONS, 'symptoms')}
      </Section>

      <Section icon="analytics-outline" title="Body" subtitle="Tap to record">
        <View className="flex-row gap-2 w-full mb-2">
          <StatCard kind="temperature" value={draft.temperature} system={system} onSave={(v) => update({ temperature: v })} />
          <StatCard kind="weight" value={draft.weight} system={system} onSave={(v) => update({ weight: v })} />
        </View>
        <View className="flex-row gap-2 w-full mb-2">
          <StatCard kind="sleep" value={draft.sleep_minutes} system={system} onSave={(v) => update({ sleep_minutes: v })} />
          <StatCard kind="water" value={draft.water_ml} system={system} onSave={(v) => update({ water_ml: v })} />
        </View>
      </Section>

      <Section icon="egg-outline" title="Vaginal discharge" collapsible defaultOpen={!!draft.discharge}>
        {single(DISCHARGE_OPTIONS, draft.discharge, (v) => update({ discharge: v }), 'teal')}
      </Section>

      <Section icon="nutrition-outline" title="Digestion" collapsible defaultOpen={draft.digestion.length > 0} count={countOf('digestion')}>
        {chips(DIGESTION_OPTIONS, 'digestion')}
      </Section>

      <Section icon="heart-outline" title="Sex & drive" collapsible defaultOpen={draft.sex_activity.length > 0} count={countOf('sex_activity')}>
        {chips(SEX_OPTIONS, 'sex_activity', 'violet')}
      </Section>

      <Section
        icon="flask-outline"
        title="Tests"
        collapsible
        defaultOpen={!!(draft.tests?.pregnancy || draft.tests?.ovulation)}
      >
        <Text className={`w-full text-xs font-bold uppercase mb-2 ${tw.muted}`}>Pregnancy test</Text>
        {single(PREGNANCY_TEST_OPTIONS, draft.tests?.pregnancy, (v) => update({ tests: { ...(draft.tests ?? {}), pregnancy: v ?? undefined } }), 'violet')}
        <Text className={`w-full text-xs font-bold uppercase mt-2 mb-2 ${tw.muted}`}>Ovulation test</Text>
        {single(OVULATION_TEST_OPTIONS, draft.tests?.ovulation, (v) => update({ tests: { ...(draft.tests ?? {}), ovulation: v ?? undefined } }), 'teal')}
      </Section>

      <Section icon="barbell-outline" title="Activity" collapsible defaultOpen={draft.physical_activity.length > 0} count={countOf('physical_activity')}>
        {chips(ACTIVITY_OPTIONS, 'physical_activity', 'teal')}
      </Section>

      <Section icon="ellipsis-horizontal-circle-outline" title="Other" collapsible defaultOpen={draft.other_factors.length > 0} count={countOf('other_factors')}>
        {chips(OTHER_OPTIONS, 'other_factors')}
      </Section>

      <Card>
        <View className="flex-row items-center mb-2">
          <Icon name="document-text-outline" size={18} color={c.rose} style={{ marginRight: 8 }} />
          <Text className={`text-base font-extrabold flex-1 ${tw.ink}`}>Note</Text>
          {draft.note ? (
            <Pressable onPress={() => update({ note: null })} hitSlop={8} accessibilityLabel="Clear note">
              <Text className={`text-sm font-bold ${tw.muted}`}>Clear</Text>
            </Pressable>
          ) : null}
        </View>
        <TextInput
          value={draft.note ?? ''}
          onChangeText={(t: string) => update({ note: t })}
          placeholder="Anything else worth remembering about today?"
          placeholderTextColor="#A89BA4"
          multiline
          maxLength={1000}
          textAlignVertical="top"
          className={`min-h-[96px] text-[15px] leading-5 ${tw.ink}`}
          accessibilityLabel="Note"
        />
      </Card>
    </Screen>
  );
}
