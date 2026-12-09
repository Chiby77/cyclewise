import React, { useEffect, useState } from 'react';
import { View, Text, Pressable, TextInput } from 'react-native';
import { Icon, type IconName } from './Icon';
import { Button, Sheet } from './ui';
import { useColors } from '@/context/ThemeContext';
import { tw } from '@/theme/tw';
import type { MeasurementSystem } from '@/db/sqlite';
import { fromDisplay, MetricKind, parseNumber, toDisplay, unitSpec, formatSleep } from '@/lib/units';

const META: Record<MetricKind, { label: string; icon: IconName; hint: string }> = {
  weight: { label: 'Weight', icon: 'scale-outline', hint: 'Weigh yourself at the same time of day for the clearest trend.' },
  temperature: {
    label: 'Temperature',
    icon: 'thermometer-outline',
    hint: 'Basal body temperature: measure right after waking, before getting up.',
  },
  sleep: { label: 'Sleep', icon: 'moon-outline', hint: 'Hours slept last night.' },
  water: { label: 'Water', icon: 'water-outline', hint: 'Total water you drank today.' },
};

type TileProps = {
  kind: MetricKind;
  /** Metric value as stored (kg, °C, minutes, ml). */
  value: number | null;
  system: MeasurementSystem;
  onSave: (metricValue: number | null) => void;
};

/** Compact tile that opens an input sheet. Converts units for display and storage. */
export function StatCard({ kind, value, system, onSave }: TileProps) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  const meta = META[kind];
  const spec = unitSpec(system, kind);
  const display = kind === 'sleep' ? formatSleep(value) : toDisplay(system, kind, value)?.toString() ?? '—';

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${meta.label}: ${value == null ? 'not logged' : `${display} ${kind === 'sleep' ? '' : spec.unit}`}. Tap to edit.`}
        className={`flex-1 rounded-2xl p-3 items-center border ${tw.surface} ${tw.border} active:opacity-80`}
      >
        <Icon name={meta.icon} size={20} color={value == null ? c.muted : c.rose} />
        <Text className={`text-[15px] font-extrabold mt-1.5 ${tw.ink}`} numberOfLines={1}>
          {display}
          {value != null && kind !== 'sleep' ? <Text className={`text-[11px] font-semibold ${tw.muted}`}> {spec.unit}</Text> : null}
        </Text>
        <Text className={`text-[11px] font-semibold ${tw.muted}`}>{meta.label}</Text>
      </Pressable>
      <MetricSheet visible={open} onClose={() => setOpen(false)} kind={kind} value={value} system={system} onSave={onSave} />
    </>
  );
}

export function MetricSheet({
  visible,
  onClose,
  kind,
  value,
  system,
  onSave,
}: TileProps & { visible: boolean; onClose: () => void }) {
  const meta = META[kind];
  const spec = unitSpec(system, kind);
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      const d = toDisplay(system, kind, value);
      setInput(d == null ? '' : String(d));
      setError(null);
    }
  }, [visible, value, system, kind]);

  const save = () => {
    if (!input.trim()) {
      onSave(null);
      onClose();
      return;
    }
    const n = parseNumber(input);
    if (n === null) return setError('Enter a number.');
    if (n < spec.min || n > spec.max) return setError(`Enter a value between ${spec.min} and ${spec.max} ${spec.unit}.`);
    onSave(fromDisplay(system, kind, n));
    onClose();
  };

  const bump = (delta: number) => {
    const n = parseNumber(input) ?? (kind === 'water' ? 0 : spec.min);
    const next = Math.min(spec.max, Math.max(spec.min, n + delta));
    setInput(String(Math.round(next * 100) / 100));
    setError(null);
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={meta.label}
      footer={
        <View className="flex-row gap-3">
          {value != null ? (
            <Button
              title="Clear"
              variant="ghost"
              onPress={() => {
                onSave(null);
                onClose();
              }}
              className="flex-1"
            />
          ) : null}
          <Button title="Save" onPress={save} className="flex-1" />
        </View>
      }
    >
      <Text className={`text-sm mb-4 ${tw.muted}`}>{meta.hint}</Text>
      <View className="flex-row items-center gap-3">
        <Pressable
          onPress={() => bump(-spec.step)}
          accessibilityLabel="Decrease"
          className={`w-12 h-12 rounded-full items-center justify-center ${tw.surface2}`}
        >
          <Text className={`text-2xl font-bold ${tw.ink}`}>−</Text>
        </Pressable>
        <View className={`flex-1 flex-row items-center rounded-2xl px-4 ${tw.surface2}`}>
          <TextInput
            value={input}
            onChangeText={(t: string) => {
              setInput(t);
              setError(null);
            }}
            keyboardType="decimal-pad"
            placeholder="—"
            placeholderTextColor="#A89BA4"
            className={`flex-1 py-4 text-2xl font-extrabold text-center ${tw.ink}`}
            accessibilityLabel={`${meta.label} in ${spec.unit}`}
            autoFocus
          />
          <Text className={`text-base font-bold ${tw.muted}`}>{spec.unit}</Text>
        </View>
        <Pressable
          onPress={() => bump(spec.step)}
          accessibilityLabel="Increase"
          className={`w-12 h-12 rounded-full items-center justify-center ${tw.surface2}`}
        >
          <Text className={`text-2xl font-bold ${tw.ink}`}>+</Text>
        </Pressable>
      </View>
      {error ? <Text className="text-sm text-red-600 mt-2 font-semibold">{error}</Text> : null}
    </Sheet>
  );
}
