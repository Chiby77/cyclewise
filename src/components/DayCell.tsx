import React from 'react';
import { Pressable, Text, View } from 'react-native';
import type { DayKind } from '@/lib/cycleEngine';
import { useColors } from '@/context/ThemeContext';

type Props = {
  label: string;
  kind: DayKind;
  isToday?: boolean;
  isSelected?: boolean;
  hasLog?: boolean;
  disabled?: boolean;
  size?: number;
  onPress?: () => void;
  accessibilityLabel?: string;
};

const KIND_LABEL: Record<DayKind, string> = {
  period: 'period day',
  predictedPeriod: 'predicted period',
  fertile: 'fertile window',
  ovulation: 'predicted ovulation',
  none: '',
};

/** One calendar day, coloured by what the cycle engine says about it. */
export function DayCell({ label, kind, isToday, isSelected, hasLog, disabled, size = 38, onPress, accessibilityLabel }: Props) {
  const c = useColors();
  let bg = 'transparent';
  let fg = c.ink;
  let border: { borderWidth?: number; borderColor?: string; borderStyle?: 'dashed' | 'solid' } = {};

  switch (kind) {
    case 'period':
      bg = c.rose;
      fg = '#FFFFFF';
      break;
    case 'predictedPeriod':
      bg = c.roseSoft;
      fg = c.rose;
      border = { borderWidth: 1.5, borderColor: c.rose, borderStyle: 'dashed' };
      break;
    case 'fertile':
      bg = c.tealSoft;
      fg = c.teal;
      break;
    case 'ovulation':
      bg = c.violetSoft;
      fg = c.violet;
      border = { borderWidth: 2, borderColor: c.violet };
      break;
  }
  if (disabled) fg = c.muted;

  const ring = isSelected
    ? { borderWidth: 2.5, borderColor: c.ink }
    : isToday
    ? { borderWidth: 2, borderColor: kind === 'period' ? c.ink : c.rose }
    : null;

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress || disabled}
      accessibilityRole="button"
      accessibilityState={{ selected: !!isSelected, disabled: !!disabled }}
      accessibilityLabel={accessibilityLabel ?? `${label}${isToday ? ', today' : ''}${KIND_LABEL[kind] ? `, ${KIND_LABEL[kind]}` : ''}${hasLog ? ', has notes' : ''}`}
      style={{ alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.45 : 1 }}
    >
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: bg,
          ...border,
          ...(ring ?? {}),
        }}
      >
        <Text style={{ color: fg, fontSize: size * 0.37, fontWeight: isToday || isSelected ? '800' : '600' }}>{label}</Text>
      </View>
      <View
        style={{
          width: 5,
          height: 5,
          borderRadius: 3,
          marginTop: 3,
          backgroundColor: hasLog ? (kind === 'period' ? c.ink : c.rose) : 'transparent',
        }}
      />
    </Pressable>
  );
}
