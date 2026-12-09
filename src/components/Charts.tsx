import React, { useState } from 'react';
import { View, Text } from 'react-native';
import Svg, { Line, Path, Circle, Rect, Text as SvgText } from 'react-native-svg';
import { useColors } from '@/context/ThemeContext';

type Point = { x: number; y: number; label?: string };

/** Minimal responsive line chart (no external chart library needed). */
export function LineChart({
  points,
  height = 150,
  color,
  yLabel,
  marker,
  decimals = 1,
}: {
  points: Point[];
  height?: number;
  color: string;
  yLabel?: (v: number) => string;
  /** Optional vertical marker (e.g. ovulation) at an x value. */
  marker?: { x: number; color: string };
  decimals?: number;
}) {
  const c = useColors();
  const [width, setWidth] = useState(0);
  const padL = 36;
  const padR = 8;
  const padT = 10;
  const padB = 20;

  if (points.length === 0) return null;
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs, minX + 1);
  let minY = Math.min(...ys);
  let maxY = Math.max(...ys);
  if (maxY - minY < 0.0001) {
    minY -= 1;
    maxY += 1;
  }
  const pad = (maxY - minY) * 0.15;
  minY -= pad;
  maxY += pad;

  const w = Math.max(1, width - padL - padR);
  const h = height - padT - padB;
  const sx = (x: number) => padL + ((x - minX) / (maxX - minX)) * w;
  const sy = (y: number) => padT + (1 - (y - minY) / (maxY - minY)) * h;
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join(' ');
  const ticks = [minY + (maxY - minY) * 0.15, (minY + maxY) / 2, maxY - (maxY - minY) * 0.15];
  const fmt = yLabel ?? ((v: number) => v.toFixed(decimals));

  return (
    <View onLayout={(e: any) => setWidth(e.nativeEvent.layout.width)} style={{ height }}>
      {width > 0 ? (
        <Svg width={width} height={height}>
          {ticks.map((t, i) => (
            <React.Fragment key={i}>
              <Line x1={padL} x2={width - padR} y1={sy(t)} y2={sy(t)} stroke={c.line} strokeDasharray="3,4" />
              <SvgText x={padL - 6} y={sy(t) + 3} fontSize={9} fill={c.muted} textAnchor="end">
                {fmt(t)}
              </SvgText>
            </React.Fragment>
          ))}
          {marker && marker.x >= minX && marker.x <= maxX ? (
            <Line x1={sx(marker.x)} x2={sx(marker.x)} y1={padT} y2={height - padB} stroke={marker.color} strokeWidth={1.5} strokeDasharray="4,3" />
          ) : null}
          <Path d={path} stroke={color} strokeWidth={2.5} fill="none" strokeLinejoin="round" strokeLinecap="round" />
          {points.map((p, i) => (
            <Circle key={i} cx={sx(p.x)} cy={sy(p.y)} r={3} fill={c.surface} stroke={color} strokeWidth={2} />
          ))}
          {points.length > 1
            ? [points[0], points[points.length - 1]].map((p, i) =>
                p.label ? (
                  <SvgText key={i} x={sx(p.x)} y={height - 4} fontSize={9} fill={c.muted} textAnchor={i ? 'end' : 'start'}>
                    {p.label}
                  </SvgText>
                ) : null
              )
            : null}
        </Svg>
      ) : null}
    </View>
  );
}

/** Vertical bars with an optional average line — used for cycle lengths. */
export function BarChart({
  bars,
  height = 150,
  color,
  average,
}: {
  bars: { label: string; value: number }[];
  height?: number;
  color: string;
  average?: number;
}) {
  const c = useColors();
  const [width, setWidth] = useState(0);
  if (!bars.length) return null;
  const padB = 18;
  const padT = 14;
  const max = Math.max(...bars.map((b) => b.value), average ?? 0) * 1.1;
  const h = height - padB - padT;
  const slot = width / bars.length;
  const bw = Math.min(28, slot * 0.6);
  const sy = (v: number) => padT + (1 - v / max) * h;

  return (
    <View onLayout={(e: any) => setWidth(e.nativeEvent.layout.width)} style={{ height }}>
      {width > 0 ? (
        <Svg width={width} height={height}>
          {bars.map((b, i) => {
            const x = i * slot + (slot - bw) / 2;
            return (
              <React.Fragment key={i}>
                <Rect x={x} y={sy(b.value)} width={bw} height={height - padB - sy(b.value)} rx={6} fill={color} opacity={0.85} />
                <SvgText x={x + bw / 2} y={sy(b.value) - 4} fontSize={10} fontWeight="bold" fill={c.ink} textAnchor="middle">
                  {b.value}
                </SvgText>
                <SvgText x={x + bw / 2} y={height - 4} fontSize={9} fill={c.muted} textAnchor="middle">
                  {b.label}
                </SvgText>
              </React.Fragment>
            );
          })}
          {average ? (
            <Line x1={0} x2={width} y1={sy(average)} y2={sy(average)} stroke={c.ink} strokeWidth={1} strokeDasharray="4,4" opacity={0.5} />
          ) : null}
        </Svg>
      ) : null}
    </View>
  );
}

export function FrequencyList({ items, color, total }: { items: { label: string; count: number }[]; color: string; total: number }) {
  const c = useColors();
  return (
    <View>
      {items.map((it) => (
        <View key={it.label} className="mb-2.5">
          <View className="flex-row justify-between mb-1">
            <Text style={{ color: c.ink, fontSize: 14, fontWeight: '600' }}>{it.label}</Text>
            <Text style={{ color: c.muted, fontSize: 13 }}>
              {it.count} day{it.count === 1 ? '' : 's'}
            </Text>
          </View>
          <View style={{ height: 8, borderRadius: 4, backgroundColor: c.surface2, overflow: 'hidden' }}>
            <View style={{ height: 8, borderRadius: 4, width: `${Math.max(4, (it.count / Math.max(1, total)) * 100)}%`, backgroundColor: color }} />
          </View>
        </View>
      ))}
    </View>
  );
}
