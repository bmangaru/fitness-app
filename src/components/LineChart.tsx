import React, { useState } from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { fmt, shortDate } from '../logic';
import { C } from '../theme';

/** A simple line over time: one dot per workout, lowest and highest on the left, first and last date below. */
export default function LineChart({ points, color = C.blue, unit = 'lb', format = fmt }: { points: { at: number; value: number }[]; color?: string; unit?: string; format?: (n: number) => string }) {
  const [width, setWidth] = useState(0);
  const height = 160;
  const pad = 10;

  if (points.length === 0) return null;
  const values = points.map((p) => p.value);
  let lo = Math.min(...values);
  let hi = Math.max(...values);
  if (hi === lo) {
    hi += 1;
    lo -= 1;
  }
  const x = (i: number) => (points.length === 1 ? width / 2 : pad + (i / (points.length - 1)) * (width - pad * 2));
  const y = (v: number) => pad + (1 - (v - lo) / (hi - lo)) * (height - pad * 2);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ');
  const last = points[points.length - 1];

  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={{ color: C.sub, fontSize: 12 }}>
          {format(lo)}–{format(hi)} {unit}
        </Text>
        <Text style={{ color, fontSize: 12, fontWeight: '700' }}>
          Latest {format(last.value)} {unit}
        </Text>
      </View>
      <View style={{ height }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 ? (
          <Svg width={width} height={height}>
            {[0.25, 0.5, 0.75].map((f) => (
              <Line key={f} x1={0} x2={width} y1={pad + f * (height - pad * 2)} y2={pad + f * (height - pad * 2)} stroke={C.line} strokeWidth={1} />
            ))}
            {points.length > 1 ? <Path d={d} stroke={color} strokeWidth={2.5} fill="none" strokeLinejoin="round" strokeLinecap="round" /> : null}
            {points.map((p, i) => (
              <Circle key={i} cx={x(i)} cy={y(p.value)} r={i === points.length - 1 ? 5 : 3} fill={i === points.length - 1 ? color : C.card} stroke={color} strokeWidth={2} />
            ))}
          </Svg>
        ) : null}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={{ color: C.sub, fontSize: 12 }}>{shortDate(points[0].at)}</Text>
        {points.length > 1 ? <Text style={{ color: C.sub, fontSize: 12 }}>{shortDate(last.at)}</Text> : null}
      </View>
    </View>
  );
}
