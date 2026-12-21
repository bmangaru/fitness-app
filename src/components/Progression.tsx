import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Text, View } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';
import { ADDED_BAR, MedalProgress, SummaryRow, TIER_LABEL, tierBarColor } from '../progress';
import { C } from '../theme';
import Medal from './Medal';

const RING = C.blue;
const LAP2 = '#3F8FE6';

/**
 * The weekly ring, like Pen Parentis's rings: it fills to 100%, then keeps going for a second lap
 * in a slightly deeper shade (capped just under two laps; the "1.3×" says the rest).
 * Fills at a steady speed when it first shows.
 */
export function WeekRingView({ pct, size = 72, stroke = 9 }: { pct: number; size?: number; stroke?: number }) {
  const [shown, setShown] = useState(0);
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const id = anim.addListener(({ value }) => setShown(value));
    Animated.timing(anim, { toValue: pct, duration: Math.min(1200, 400 + pct * 6), easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
    return () => anim.removeListener(id);
  }, [pct, anim]);

  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const lap1 = (Math.min(100, shown) / 100) * circ;
  const extra = shown > 100 ? (Math.min(shown - 100, 99.5) / 100) * circ : 0;
  return (
    <Svg width={size} height={size} accessibilityElementsHidden importantForAccessibility="no">
      <G rotation={-90} origin={`${size / 2}, ${size / 2}`}>
        <Circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={RING} strokeOpacity={0.22} strokeWidth={stroke} />
        {lap1 > 0 ? <Circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={RING} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${lap1} ${circ}`} /> : null}
        {extra > 0 ? <Circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={LAP2} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${extra} ${circ}`} /> : null}
      </G>
    </Svg>
  );
}

/** A medal's progress bar: the tier you hold now, plus green for what was just added. */
export function MedalBar({ now, add = 0, tier }: { now: number; add?: number; tier: MedalProgress['tier'] }) {
  return (
    <View style={{ height: 8, borderRadius: 4, backgroundColor: C.line, overflow: 'hidden', flexDirection: 'row' }}>
      <View style={{ width: `${Math.max(0, Math.min(100, now))}%`, backgroundColor: tierBarColor(tier) }} />
      {add > 0 ? <View style={{ width: `${Math.max(1.5, Math.min(100 - now, add))}%`, backgroundColor: ADDED_BAR }} /> : null}
    </View>
  );
}

/** One medal: art, name, the tier you hold, the bar and "X / Y · N to go". */
export function MedalRow({ p, size = 52 }: { p: MedalProgress; size?: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
      <Medal medal={p} tier={p.tier} size={size} />
      <View style={{ flex: 1, gap: 5 }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
          <Text style={{ color: C.text, fontSize: 16, fontWeight: '700', flexShrink: 1 }} numberOfLines={1}>
            {p.name}
          </Text>
          <Text style={{ color: p.tier ? tierBarColor(p.tier) : C.sub, fontSize: 12, fontWeight: '800', letterSpacing: 0.6 }}>{p.tier ? TIER_LABEL[p.tier].toUpperCase() : 'NOT YET'}</Text>
        </View>
        <MedalBar now={p.pct} tier={p.tier} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
          <Text style={{ color: C.sub, fontSize: 12 }} numberOfLines={1}>
            {p.progressText}
          </Text>
          {!p.maxed ? <Text style={{ color: C.sub, fontSize: 12 }}>{p.toGoText}</Text> : null}
        </View>
      </View>
    </View>
  );
}

/** "Next medals" row on the Finish summary: before in the tier colour, this workout in green. */
export function NextMedalRow({ row }: { row: SummaryRow }) {
  const a = row.after;
  const target = row.before.next;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <Medal medal={a} tier={a.tier} size={42} />
      <View style={{ flex: 1, gap: 5 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
          <Text style={{ color: C.text, fontSize: 15, fontWeight: '700', flexShrink: 1 }} numberOfLines={1}>
            {a.name}
          </Text>
          {row.unlocked && a.tier ? (
            <Text style={{ color: ADDED_BAR, fontSize: 12, fontWeight: '800' }}>{TIER_LABEL[a.tier].toUpperCase()} UNLOCKED</Text>
          ) : target != null ? (
            <Text style={{ color: C.sub, fontSize: 12 }}>{a.toGoText}</Text>
          ) : null}
        </View>
        <MedalBar now={row.bar.now} add={row.bar.add} tier={row.before.tier} />
      </View>
    </View>
  );
}
