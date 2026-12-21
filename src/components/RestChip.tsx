import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { tap } from '../haptics';
import { clock } from '../logic';
import { C } from '../theme';
import type { Rest } from '../types';

/**
 * The rest timer for one exercise. Gray "⏱ 2:00" when idle; blue and counting down after you
 * tick a set. Tap it to open ‹ › (30 s steps): idle, that changes this exercise's rest time;
 * while resting, it changes this rest, and Skip ends it.
 */
export default function RestChip({
  restSec,
  rest,
  now,
  open,
  onOpen,
  onStep,
  onAdjust,
  onSkip,
}: {
  restSec: number;
  rest: Rest | null;
  now: number;
  open: boolean;
  onOpen: (open: boolean) => void;
  onStep: (dir: 1 | -1) => void;
  onAdjust: (dir: 1 | -1) => void;
  onSkip: () => void;
}) {
  const left = rest ? Math.max(0, Math.ceil((rest.endsAt - now) / 1000)) : 0;
  const resting = !!rest && left > 0;

  // Closes by itself a few seconds after the last tap.
  const close = useRef(onOpen);
  close.current = onOpen;
  useEffect(() => {
    if (!open) return;
    const id = setTimeout(() => close.current(false), 4000);
    return () => clearTimeout(id);
  }, [open, restSec, rest?.endsAt]);

  if (!open) {
    const pct = resting ? Math.min(1, left / rest!.totalSec) : 0;
    return (
      <Pressable
        onPress={() => {
          tap();
          onOpen(true);
        }}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={resting ? `Resting, ${clock(left)} left. Tap to change` : `Rest time ${restSec ? clock(restSec) : 'off'}. Tap to change`}
        style={[st.chip, resting && { backgroundColor: C.blueDeep }]}
      >
        {resting ? <View style={[st.fill, { width: `${pct * 100}%` }]} /> : null}
        <Ionicons name="timer-outline" size={14} color={resting ? C.blueSoft : C.sub} />
        <Text style={[st.text, resting && { color: C.blueSoft }]}>{resting ? clock(left) : restSec ? clock(restSec) : 'Off'}</Text>
      </Pressable>
    );
  }

  const step = (dir: 1 | -1) => {
    tap();
    if (resting) onAdjust(dir);
    else onStep(dir);
  };

  return (
    <View style={[st.chip, st.openChip, resting && { backgroundColor: C.blueDeep }]}>
      <Pressable onPress={() => step(-1)} hitSlop={8} accessibilityRole="button" accessibilityLabel={resting ? '30 seconds less rest' : 'Shorter rest'} style={st.arrow}>
        <Ionicons name="chevron-back" size={18} color={resting ? C.blueSoft : C.text} />
      </Pressable>
      <Pressable onPress={() => onOpen(false)} hitSlop={4} accessibilityRole="button" accessibilityLabel="Close">
        <Text style={[st.text, st.value, resting && { color: C.blueSoft }]}>{resting ? clock(left) : restSec ? clock(restSec) : 'Off'}</Text>
      </Pressable>
      <Pressable onPress={() => step(1)} hitSlop={8} accessibilityRole="button" accessibilityLabel={resting ? '30 seconds more rest' : 'Longer rest'} style={st.arrow}>
        <Ionicons name="chevron-forward" size={18} color={resting ? C.blueSoft : C.text} />
      </Pressable>
      {resting ? (
        <Pressable
          onPress={() => {
            tap();
            onSkip();
          }}
          hitSlop={6}
          accessibilityRole="button"
          style={{ paddingLeft: 4, paddingRight: 6 }}
        >
          <Text style={{ color: C.blue, fontSize: 13, fontWeight: '700' }}>Skip</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, height: 30, borderRadius: 999, backgroundColor: C.line, overflow: 'hidden' },
  openChip: { paddingHorizontal: 2, gap: 0 },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: C.blueChip },
  text: { color: C.sub, fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'] },
  value: { color: C.text, minWidth: 40, textAlign: 'center' },
  arrow: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
});
