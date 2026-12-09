import React from 'react';
import { View } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';
import { useColors } from '@/context/ThemeContext';

type Props = {
  size?: number;
  cycleLength: number;
  periodLength: number;
  fertileStartDay: number | null;
  ovulationDay: number | null;
  /** 1-based cycle day for the "today" marker; clamped to the ring. */
  todayDay: number | null;
  children?: React.ReactNode;
};

/** A ring showing the whole cycle: period, fertile window, ovulation and today. */
export function CycleRing({ size = 240, cycleLength, periodLength, fertileStartDay, ovulationDay, todayDay, children }: Props) {
  const c = useColors();
  const stroke = 16;
  const r = (size - stroke - 12) / 2;
  const cx = size / 2;
  const circ = 2 * Math.PI * r;
  const L = Math.max(cycleLength, todayDay ?? 0, 1);
  const dayLen = circ / L;
  const gap = 2;

  const arc = (fromDay: number, toDay: number, color: string, key: string) => {
    const start = (fromDay - 1) * dayLen;
    const len = Math.max(0, (toDay - fromDay + 1) * dayLen - gap);
    return (
      <Circle
        key={key}
        cx={cx}
        cy={cx}
        r={r}
        fill="none"
        stroke={color}
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={`${len} ${circ}`}
        strokeDashoffset={-start}
      />
    );
  };

  const point = (day: number) => {
    const angle = ((day - 0.5) / L) * 2 * Math.PI - Math.PI / 2;
    return { x: cx + r * Math.cos(angle), y: cx + r * Math.sin(angle) };
  };

  const today = todayDay ? point(Math.min(todayDay, L)) : null;
  const ov = ovulationDay && ovulationDay <= L ? point(ovulationDay) : null;

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Circle cx={cx} cy={cx} r={r} fill="none" stroke={c.surface2} strokeWidth={stroke} />
        <G rotation={-90} origin={`${cx}, ${cx}`}>
          {arc(1, Math.min(periodLength, L), c.rose, 'period')}
          {fertileStartDay && ovulationDay
            ? arc(Math.max(1, fertileStartDay), Math.min(ovulationDay, L), c.teal, 'fertile')
            : null}
        </G>
        {ov ? <Circle cx={ov.x} cy={ov.y} r={stroke / 2 - 1} fill={c.violet} /> : null}
        {today ? (
          <>
            <Circle cx={today.x} cy={today.y} r={stroke / 2 + 5} fill={c.surface} />
            <Circle cx={today.x} cy={today.y} r={stroke / 2} fill={c.ink} />
          </>
        ) : null}
      </Svg>
      {children}
    </View>
  );
}
