import React from 'react';
import { View } from 'react-native';
import Svg, { Circle, Ellipse, G, Line, Path, Rect } from 'react-native-svg';
import { MUSCLES } from '../library';
import { GROUPS } from '../theme';
import type { Muscle } from '../types';

// A body outline with the worked muscle filled in, on a tile in the group's colour
// (blue Push, red Pull, orange Legs, purple Core). Drawn on a 64 × 64 grid.

const TORSO = 'M21 17 Q32 13 43 17 L47 22 L45 29 L43 54 L21 54 L19 29 L17 22 Z';
const ARMS = 'M17 22 L11 44 Q11 47 14 47 L19 30 M47 22 L53 44 Q53 47 50 47 L45 30';
const FLEX = 'M9 40 Q9 31 18 30 Q27 24 35 30 L37 22 Q37 11 45 10 Q53 10 53 18 L51 41 Q50 52 40 52 L15 52 Q9 51 9 45 Z';
const LEGS = 'M20 8 L44 8 L43 30 L41 56 L34 56 L32 28 L30 56 L23 56 L21 30 Z';

function Glyph({ muscle, c }: { muscle: Muscle; c: string }) {
  const line = { fill: 'none', stroke: c, strokeOpacity: 0.45, strokeWidth: 2, strokeLinejoin: 'round' as const };
  const head = <Circle cx={32} cy={8} r={4} {...line} />;
  switch (muscle) {
    case 'chest':
      return (
        <G>
          <Path d={TORSO} {...line} />
          {head}
          <Path d="M22 20 Q27 17 31 19 L31 30 Q26 32 21 29 Z M42 20 Q37 17 33 19 L33 30 Q38 32 43 29 Z" fill={c} />
        </G>
      );
    case 'shoulders':
      return (
        <G>
          <Path d={TORSO} {...line} />
          <Path d={ARMS} {...line} />
          {head}
          <Path d="M21 16 Q14 16 13 24 L13 31 L19 31 L21 22 Z M43 16 Q50 16 51 24 L51 31 L45 31 L43 22 Z" fill={c} />
        </G>
      );
    case 'triceps':
      return (
        <G>
          <Path d={FLEX} {...line} />
          <Path d="M12 44 Q24 48 39 45" fill="none" stroke={c} strokeWidth={5} strokeLinecap="round" />
          <Path d="M11 45 Q22 49 38 47 L40 51 L15 51 Q11 50 11 46 Z" fill={c} />
        </G>
      );
    case 'back':
      return (
        <G>
          <Path d={TORSO} {...line} />
          {head}
          <Path d="M20 22 L30 25 L31 46 Q25 43 23 36 Z M44 22 L34 25 L33 46 Q39 43 41 36 Z" fill={c} />
        </G>
      );
    case 'biceps':
      return (
        <G>
          <Path d={FLEX} {...line} />
          <Path d="M13 38 Q14 33 19 32 Q27 26 34 31 L35 37 Q24 40 13 40 Z" fill={c} />
        </G>
      );
    case 'quads':
      return (
        <G>
          <Path d={LEGS} {...line} />
          <Path d="M21 11 L30 11 L30 30 L24 33 L22 29 Z M43 11 L34 11 L34 30 L40 33 L42 29 Z" fill={c} />
        </G>
      );
    case 'hamstrings':
      return (
        <G>
          <Path d={LEGS} {...line} />
          <Line x1={20} y1={15} x2={44} y2={15} stroke={c} strokeOpacity={0.45} strokeWidth={1.5} />
          <Path d="M22 20 L30 20 L30 33 L24 35 Z M42 20 L34 20 L34 33 L40 35 Z" fill={c} />
        </G>
      );
    case 'glutes':
      return (
        <G>
          <Path d={LEGS} {...line} />
          <Ellipse cx={26} cy={15} rx={6} ry={6} fill={c} />
          <Ellipse cx={38} cy={15} rx={6} ry={6} fill={c} />
        </G>
      );
    case 'calves':
      return (
        <G>
          <Path d={LEGS} {...line} />
          <Path d="M23 38 Q27 36 30 38 L30 52 L24 52 Z M41 38 Q37 36 34 38 L34 52 L40 52 Z" fill={c} />
        </G>
      );
    case 'abs':
      return (
        <G>
          <Path d={TORSO} {...line} />
          {head}
          <G fill={c}>
            <Rect x={26} y={28} width={5} height={6} rx={1.5} />
            <Rect x={33} y={28} width={5} height={6} rx={1.5} />
            <Rect x={26} y={36} width={5} height={6} rx={1.5} />
            <Rect x={33} y={36} width={5} height={6} rx={1.5} />
            <Rect x={26} y={44} width={5} height={7} rx={1.5} />
            <Rect x={33} y={44} width={5} height={7} rx={1.5} />
          </G>
        </G>
      );
    case 'cardio':
      return (
        <G>
          <Path d={TORSO} {...line} />
          {head}
          <Path d="M35 34 C35 34 27 29 27 24.5 C27 22 29 20.5 31 20.5 C32.5 20.5 34 21.5 35 23 C36 21.5 37.5 20.5 39 20.5 C41 20.5 43 22 43 24.5 C43 29 35 34 35 34 Z" fill={c} />
        </G>
      );
    default:
      return (
        <G>
          <Line x1={20} y1={32} x2={44} y2={32} stroke={c} strokeWidth={3} strokeLinecap="round" />
          <Rect x={13} y={22} width={7} height={20} rx={2.5} fill={c} />
          <Rect x={44} y={22} width={7} height={20} rx={2.5} fill={c} />
        </G>
      );
  }
}

/** The muscle's icon on its group-coloured tile. */
export default function MuscleBadge({ muscle, size = 32 }: { muscle: Muscle; size?: number }) {
  const g = GROUPS[MUSCLES[muscle]?.group ?? 'other'];
  return (
    <View
      accessibilityLabel={MUSCLES[muscle]?.label}
      style={{ width: size, height: size, borderRadius: size * 0.29, backgroundColor: g.deep, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}
    >
      <Svg width={size * 0.92} height={size * 0.92} viewBox="0 0 64 64">
        <Glyph muscle={muscle} c={g.color} />
      </Svg>
    </View>
  );
}

