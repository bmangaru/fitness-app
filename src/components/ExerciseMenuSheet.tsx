import { Ionicons } from '@expo/vector-icons';
import React, { useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as haptic from '../haptics';
import { C } from '../theme';
import type { Muscle } from '../types';
import MuscleBadge from './MuscleIcon';
import Sheet from './Sheet';

type Icon = React.ComponentProps<typeof Ionicons>['name'];

export type ExerciseMenu = {
  name: string;
  muscle: Muscle;
  /** "Goal 8–12 reps · 3 sets" */
  sub: string;
  /** Position in today's workout (0-based) and how many exercises there are. */
  index: number;
  count: number;
  /** The three tiles' small lines: "25 × 12 last", "8–12 · 1:30", "Cue · setup". */
  history: string;
  range: string;
  rangeLabel: string;
  notes: string;
  /** "biceps": for "Swap for another biceps exercise". */
  muscleWord: string;
  skipped: boolean;
};

/**
 * The exercise's "…" menu (Round 22, layout B): History, Rep range and Notes as tiles on top;
 * Skip today, Replace and Order for today; Remove set apart at the bottom. Swipe down or tap
 * outside to close (no Cancel).
 */
export default function ExerciseMenuSheet({
  menu,
  onClose,
  onHidden,
  onHistory,
  onRange,
  onNotes,
  onSkip,
  onUnskip,
  onReplace,
  onMove,
  onRemove,
}: {
  menu: ExerciseMenu | null;
  onClose: () => void;
  /** The sheet is fully gone: safe to open another sheet (Skip, Replace). */
  onHidden?: () => void;
  onHistory: () => void;
  onRange: () => void;
  onNotes: () => void;
  onSkip: () => void;
  onUnskip: () => void;
  onReplace: () => void;
  onMove: (by: -1 | 1) => void;
  onRemove: () => void;
}) {
  // Keep the last menu on screen while the sheet slides away.
  const kept = useRef(menu);
  if (menu) kept.current = menu;
  const m = kept.current;

  return (
    <Sheet visible={!!menu} onClose={onClose} onHidden={onHidden}>
      {m ? (
        <SafeAreaView edges={['bottom']} style={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: 10, gap: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <MuscleBadge muscle={m.muscle} size={40} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: C.text, fontSize: 19, fontWeight: '800' }} numberOfLines={1}>
                {m.name}
              </Text>
              <Text style={{ color: C.blue, fontSize: 13, fontWeight: '600' }} numberOfLines={1}>
                {m.sub}
              </Text>
            </View>
          </View>

          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Tile icon="time-outline" color={C.purple} bg={C.purpleDeep} label="History" sub={m.history} onPress={onHistory} />
            <Tile icon="timer-outline" color={C.green} bg={C.greenDeep} label={m.rangeLabel} sub={m.range} onPress={onRange} />
            <Tile icon="document-text-outline" color={C.blue} bg={C.blueDeep} label="Notes" sub={m.notes} onPress={onNotes} />
          </View>

          <View>
            <Text style={st.label}>TODAY</Text>
            <View style={st.group}>
              {m.skipped ? (
                <Row icon="arrow-undo-outline" color={C.orange} bg={C.orangeDeep} label="Undo skip" sub="Put the skipped sets back" onPress={onUnskip} />
              ) : (
                <Row icon="play-skip-forward-outline" color={C.orange} bg={C.orangeDeep} label="Skip today" sub="Sore or short on time · stays in the routine" onPress={onSkip} />
              )}
              <Row icon="swap-horizontal" color={C.blue} bg={C.blueDeep} label="Replace exercise" sub={`Swap for another ${m.muscleWord} exercise`} onPress={onReplace} />
              <View style={[st.row, { borderBottomWidth: 0 }]}>
                <Badge icon="swap-vertical" color={C.faint} bg={C.line} />
                <View style={{ flex: 1 }}>
                  <Text style={st.rowLabel}>Order</Text>
                  <Text style={st.rowSub}>
                    {m.index + 1} of {m.count} exercises
                  </Text>
                </View>
                <Arrow icon="arrow-up" label="Move up" disabled={m.index === 0} onPress={() => onMove(-1)} />
                <Arrow icon="arrow-down" label="Move down" disabled={m.index >= m.count - 1} onPress={() => onMove(1)} />
              </View>
            </View>
          </View>

          <Pressable onPress={onRemove} style={({ pressed }) => [st.group, st.row, { borderBottomWidth: 0 }, pressed && { backgroundColor: '#2A3039' }]} accessibilityRole="button">
            <Badge icon="trash-outline" color={C.red} bg={C.redDeep} />
            <View style={{ flex: 1 }}>
              <Text style={[st.rowLabel, { color: C.red }]}>Remove from workout</Text>
              <Text style={st.rowSub}>Only today’s workout</Text>
            </View>
          </Pressable>
        </SafeAreaView>
      ) : null}
    </Sheet>
  );
}

function Badge({ icon, color, bg, size = 32 }: { icon: Icon; color: string; bg: string; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: 9, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={icon} size={size * 0.53} color={color} />
    </View>
  );
}

function Tile({ icon, color, bg, label, sub, onPress }: { icon: Icon; color: string; bg: string; label: string; sub: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={() => (haptic.tap(), onPress())}
      style={({ pressed }) => [st.tile, pressed && { backgroundColor: '#2A3039' }]}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${sub}`}
    >
      <Badge icon={icon} color={color} bg={bg} size={36} />
      <Text style={{ color: C.text, fontSize: 13.5, fontWeight: '600' }} numberOfLines={1}>
        {label}
      </Text>
      <Text style={{ color: C.sub, fontSize: 11.5, textAlign: 'center' }} numberOfLines={1} adjustsFontSizeToFit>
        {sub}
      </Text>
    </Pressable>
  );
}

function Row({ icon, color, bg, label, sub, onPress }: { icon: Icon; color: string; bg: string; label: string; sub: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [st.row, pressed && { backgroundColor: '#2A3039' }]} accessibilityRole="button" accessibilityLabel={label} accessibilityHint={sub}>
      <Badge icon={icon} color={color} bg={bg} />
      <View style={{ flex: 1 }}>
        <Text style={st.rowLabel}>{label}</Text>
        <Text style={st.rowSub} numberOfLines={1}>
          {sub}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={16} color="#5B6472" />
    </Pressable>
  );
}

function Arrow({ icon, label, disabled, onPress }: { icon: Icon; label: string; disabled: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={4}
      style={[st.arrow, disabled && { opacity: 0.35 }]}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
    >
      <Ionicons name={icon} size={16} color={C.text} />
    </Pressable>
  );
}

const st = StyleSheet.create({
  label: { color: C.sub, fontSize: 12, fontWeight: '700', letterSpacing: 0.8, paddingHorizontal: 4, paddingBottom: 6 },
  group: { backgroundColor: '#232932', borderRadius: 16, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 11, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  rowLabel: { color: C.text, fontSize: 16, fontWeight: '600' },
  rowSub: { color: C.sub, fontSize: 12.5, marginTop: 1 },
  tile: { flex: 1, alignItems: 'center', gap: 6, paddingVertical: 12, paddingHorizontal: 8, borderRadius: 16, backgroundColor: '#232932' },
  arrow: { width: 34, height: 34, borderRadius: 17, backgroundColor: C.line, alignItems: 'center', justifyContent: 'center' },
});
