import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import * as haptic from '../haptics';
import { fmt } from '../logic';
import { PRESETS, PresetId, presetOf, rangeOf, REP_LIMITS, STEPS } from '../plan';
import { C } from '../theme';
import type { Exercise } from '../types';

type Value = Pick<Exercise, 'repMin' | 'repMax' | 'step' | 'kind'>;

const LOOK: Record<PresetId, { color: string; bg: string; sub?: string }> = {
  heavy: { color: '#FF9F6B', bg: '#3A2217' },
  standard: { color: '#6EA8FF', bg: '#17294A' },
  light: { color: '#7FDCB4', bg: '#173A2C' },
  custom: { color: '#C79BFF', bg: '#2B2140', sub: 'Pick your own with From and To' },
};

function Icon({ id, color }: { id: PresetId; color: string }) {
  const p = { stroke: color, strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24">
      {id === 'heavy' ? (
        <>
          <Path d="M9 7a3 3 0 0 1 6 0" {...p} />
          <Path d="M7 9h10l2 11H5z" {...p} />
        </>
      ) : id === 'standard' ? (
        <>
          <Circle cx="12" cy="12" r="8" {...p} />
          <Circle cx="12" cy="12" r="4" {...p} />
          <Circle cx="12" cy="12" r="0.8" fill={color} />
        </>
      ) : id === 'light' ? (
        <Path d="M20 4C11 4 6 9 5 19M20 4c0 8-5 12-13 12M12 11l-4 4" {...p} />
      ) : (
        <>
          <Path d="M5 7h8M17 7h2M5 17h2M11 17h8" {...p} />
          <Circle cx="15" cy="7" r="2" {...p} />
          <Circle cx="9" cy="17" r="2" {...p} />
        </>
      )}
    </Svg>
  );
}

/** Where the range sits on a 4–20 scale. */
function RangeBar({ min, max, color }: { min: number; max: number; color: string }) {
  const lo = 4;
  const hi = 20;
  const W = 84;
  const x = ((Math.max(lo, min) - lo) / (hi - lo)) * W;
  const w = Math.max(4, ((Math.min(hi, max) - Math.max(lo, min)) / (hi - lo)) * W);
  return (
    <View style={{ width: W, gap: 4 }} accessibilityElementsHidden importantForAccessibility="no">
      <View style={{ height: 8, borderRadius: 4, backgroundColor: '#13171D' }}>
        <View style={{ position: 'absolute', left: x, width: w, top: 0, bottom: 0, borderRadius: 4, backgroundColor: color }} />
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        {['4', '12', '20'].map((t) => (
          <Text key={t} style={{ color: '#6B7482', fontSize: 10 }}>
            {t}
          </Text>
        ))}
      </View>
    </View>
  );
}

function Stepper({ label, value, onStep, min, max }: { label: string; value: number; onStep: (d: 1 | -1) => void; min: number; max: number }) {
  const btn = (d: 1 | -1) => {
    const off = d < 0 ? value <= min : value >= max;
    return (
      <Pressable
        onPress={() => !off && onStep(d)}
        disabled={off}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={`${label} ${d < 0 ? 'down' : 'up'}`}
        style={[st.stepBtn, off && { opacity: 0.35 }]}
      >
        <Ionicons name={d < 0 ? 'remove' : 'add'} size={20} color={C.text} />
      </Pressable>
    );
  };
  return (
    <View style={st.stepper}>
      {btn(-1)}
      <View style={{ alignItems: 'center', minWidth: 36 }}>
        <Text style={{ color: C.text, fontSize: 22, fontWeight: '800' }}>{value}</Text>
        <Text style={{ color: C.sub, fontSize: 10, fontWeight: '700', letterSpacing: 0.6 }}>{label.toUpperCase()}</Text>
      </View>
      {btn(1)}
    </View>
  );
}

/** Rep range presets, From/To steppers and the weight step, for Edit exercise. */
export default function RepRange({ value, onChange }: { value: Value; onChange: (v: Value) => void }) {
  const r = rangeOf(value);
  const preset = presetOf(value);
  const set = (p: Partial<Value>) => {
    haptic.tap();
    onChange({ repMin: r.repMin, repMax: r.repMax, step: r.step, ...p });
  };
  const rows: { id: PresetId; name: string; min: number; max: number; sub: string }[] = [
    ...PRESETS.map((p) => ({ id: p.id as PresetId, name: p.name, min: p.repMin, max: p.repMax, sub: p.sub })),
    { id: 'custom', name: 'Custom', min: preset === 'custom' ? r.repMin : 10, max: preset === 'custom' ? r.repMax : 14, sub: LOOK.custom.sub! },
  ];

  return (
    <View style={{ gap: 14 }}>
      <View style={{ gap: 8 }}>
        {rows.map((p) => {
          const on = preset === p.id;
          const look = LOOK[p.id];
          return (
            <Pressable
              key={p.id}
              onPress={() => set({ repMin: p.min, repMax: p.max })}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${p.name}, ${p.min} to ${p.max} reps`}
              style={[st.row, on && { borderColor: '#4C8DF6', backgroundColor: '#16233A' }]}
            >
              <View style={[st.tile, { backgroundColor: look.bg }]}>
                <Icon id={p.id} color={look.color} />
              </View>
              <View style={{ flex: 1, gap: 1 }}>
                <Text style={{ color: C.text, fontSize: 15, fontWeight: '700' }}>
                  {p.name}
                  {p.id !== 'custom' || on ? <Text style={{ color: look.color, fontWeight: '800' }}>{`  ${p.min}–${p.max}`}</Text> : null}
                </Text>
                <Text style={{ color: C.sub, fontSize: 12 }}>{p.sub}</Text>
              </View>
              <RangeBar min={p.min} max={p.max} color={look.color} />
            </Pressable>
          );
        })}
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Stepper label="From" value={r.repMin} min={REP_LIMITS.min} max={r.repMax} onStep={(d) => set({ repMin: r.repMin + d })} />
        <Text style={{ color: C.sub, fontSize: 15 }}>to</Text>
        <Stepper label="To" value={r.repMax} min={r.repMin} max={REP_LIMITS.max} onStep={(d) => set({ repMax: r.repMax + d })} />
      </View>
      <Text style={{ color: C.sub, fontSize: 13, lineHeight: 18, marginHorizontal: 4 }}>
        {value.kind === 'bodyweight'
          ? `Lift adds a rep each time until every set reaches ${r.repMax}, then adds a set.`
          : value.kind === 'assisted'
            ? `Lift adds a rep each time until every set reaches ${r.repMax}, then takes ${fmt(r.step)} lb of help off and starts back at ${r.repMin}.`
            : `Lift adds a rep each time until every set reaches ${r.repMax}, then adds ${fmt(r.step)} lb and starts back at ${r.repMin}.`}
      </Text>

      {value.kind === 'bodyweight' ? null : (
      <View style={{ gap: 8 }}>
        <Text style={st.label}>{value.kind === 'assisted' ? 'HELP STEP' : 'WEIGHT STEP'}</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {STEPS.map((n, i) => {
            const on = r.step === n;
            return (
              <Pressable
                key={n}
                onPress={() => set({ step: n })}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                accessibilityLabel={`${fmt(n)} pounds`}
                style={[st.chip, on && { backgroundColor: C.text }]}
              >
                <View style={[st.plate, { width: 8 + i * 4, height: 8 + i * 4, borderColor: on ? C.bg : C.sub }]} />
                <Text style={{ color: on ? C.bg : C.text, fontSize: 14, fontWeight: '700' }}>{fmt(n)} lb</Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={{ color: C.sub, fontSize: 13, marginHorizontal: 4 }}>{value.kind === 'assisted' ? 'How much help Lift takes off when you move up.' : 'How much Lift adds when you move up.'}</Text>
      </View>
      )}
    </View>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12, borderWidth: 2, borderColor: 'transparent', backgroundColor: C.line },
  tile: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  stepper: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: C.card, borderRadius: 14, padding: 6 },
  stepBtn: { width: 38, height: 38, borderRadius: 10, backgroundColor: C.line, alignItems: 'center', justifyContent: 'center' },
  label: { color: C.sub, fontSize: 12, fontWeight: '700', letterSpacing: 0.6, marginHorizontal: 4 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, height: 38, borderRadius: 19, backgroundColor: C.line },
  plate: { borderRadius: 99, borderWidth: 2 },
});
