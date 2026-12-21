import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import type { MedalDef, Tier } from '../progress';

// One round medal around an icon or a short glyph ("DEC" for a monthly medal). From Pen
// Parentis, redrawn with SVG gradients. Each tier has its own look:
//   locked  — dashed outline, faded icon and a small lock
//   bronze  — warm copper ring · silver — metallic ring · gold — warm gold ring
//   diamond — icy blue-violet ring with a small gem on top

const STYLE: Record<Tier, { ring: string[]; inner: string; ink: string }> = {
  bronze: { ring: ['#EDBB8A', '#A8632F'], inner: '#FFF6EC', ink: '#6B3A12' },
  silver: { ring: ['#FFFFFF', '#D9DEE7', '#8E98AB', '#C9CFDA', '#6C7588'], inner: '#F7F8FB', ink: '#2B3346' },
  gold: { ring: ['#F6DD93', '#C8912B'], inner: '#FFF8E6', ink: '#6E4A07' },
  diamond: { ring: ['#E6FBFF', '#8FE3FF', '#7C9BFF', '#B89CFF', '#F2E9FF'], inner: '#F7FAFF', ink: '#3B3FA8' },
};

export const TIER_INK: Record<Tier, string> = { bronze: '#EDBB8A', silver: '#E6E9F0', gold: '#F6DD93', diamond: '#CFC2FF' };

export default function Medal({ medal, tier, size = 64 }: { medal: Pick<MedalDef, 'icon' | 'glyph' | 'id'>; tier: Tier | null; size?: number }) {
  const inner = size * 0.77;
  const content = (ink: string) =>
    medal.glyph ? (
      <Text style={{ fontSize: Math.round(size * 0.22), fontWeight: '800', letterSpacing: -0.5, color: ink }}>{medal.glyph}</Text>
    ) : (
      <Ionicons name={medal.icon as any} size={Math.round(size * 0.36)} color={ink} />
    );

  if (!tier) {
    const badge = Math.max(16, Math.round(size * 0.26));
    return (
      <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: Math.max(2, size * 0.028), borderStyle: 'dashed', borderColor: '#3A424E', backgroundColor: '#151A21', alignItems: 'center', justifyContent: 'center' }}>
        {content('#4A5260')}
        <View style={{ position: 'absolute', right: size * 0.02, bottom: size * 0.02, width: badge, height: badge, borderRadius: badge / 2, backgroundColor: '#1A1F27', borderWidth: 1.5, borderColor: '#3A424E', alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="lock-closed" size={Math.round(badge * 0.55)} color="#6B7482" />
        </View>
      </View>
    );
  }

  const t = STYLE[tier];
  const gid = `ring-${tier}`;
  const gem = Math.max(10, size * 0.19);
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Defs>
          <LinearGradient id={gid} x1="0.1" y1="0" x2="0.9" y2="1">
            {t.ring.map((c, i) => (
              <Stop key={i} offset={t.ring.length === 1 ? 0 : i / (t.ring.length - 1)} stopColor={c} />
            ))}
          </LinearGradient>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={size / 2} fill={`url(#${gid})`} />
        <Circle cx={size / 2} cy={size / 2} r={inner / 2} fill={t.inner} stroke={tier === 'silver' ? 'rgba(108,117,136,0.28)' : 'none'} strokeWidth={2} />
      </Svg>
      <View style={{ position: 'absolute', left: 0, top: 0, width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>{content(t.ink)}</View>
      {tier === 'diamond' ? (
        <Svg width={gem * 1.5} height={gem * 1.5} style={{ position: 'absolute', top: -gem * 0.7, left: size / 2 - (gem * 1.5) / 2 }}>
          <Defs>
            <LinearGradient id="gem" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor="#FFFFFF" />
              <Stop offset="0.5" stopColor="#8FE3FF" />
              <Stop offset="1" stopColor="#A88BFF" />
            </LinearGradient>
          </Defs>
          <Rect x={gem * 0.25} y={gem * 0.25} width={gem} height={gem} rx={3} fill="url(#gem)" stroke="#FFFFFF" strokeWidth={2} transform={`rotate(45 ${gem * 0.75} ${gem * 0.75})`} />
        </Svg>
      ) : null}
    </View>
  );
}
