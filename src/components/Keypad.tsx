import { Ionicons } from '@expo/vector-icons';
import React, { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as haptic from '../haptics';
import { press, type FieldSpec, type Key, type Typing } from '../keypad';
import { C } from '../theme';

export type Host = React.ComponentRef<typeof View>;

const BLUE = '#1F6FEB';
const OUTLINE = '#4C8DF6';

/**
 * Lift's number pad. Digits, ".", ⌫, hide, − / + by the box's step, and one big action key:
 * blue Next, or green Start rest / Done at the end of a set.
 */
export default function Keypad({
  spec,
  title,
  flow,
  hint,
  big,
  action,
  onKey,
  onAction,
  onHide,
}: {
  spec: FieldSpec;
  /** "SET 2 · " before the flow. */
  title: string;
  /** Box names in order, with the one you're in lit up: LBS → REPS. */
  flow: { label: string; on: boolean }[];
  /** Right side of the strip: "Last time 135 × 8". */
  hint: string;
  /** Rest step: the time, shown big in the strip. */
  big?: string;
  action: { label: string; kind: 'next' | 'go' };
  onKey: (k: Key) => void;
  onAction: () => void;
  onHide: () => void;
}) {
  const key = (k: Key) => {
    haptic.tap();
    onKey(k);
  };
  return (
    <View style={st.pad}>
      <View style={[st.strip, big ? { height: 64 } : null]}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={st.flow} numberOfLines={1}>
            {title}
            {flow.map((f, i) => (
              <Text key={f.label} style={f.on ? { color: '#6EA8FF' } : null}>
                {i ? ' → ' : ''}
                {f.label}
              </Text>
            ))}
          </Text>
          {big ? <Text style={st.hint}>{hint}</Text> : null}
        </View>
        {big ? (
          <View style={st.bigBox}>
            <Text style={st.bigText}>{big}</Text>
          </View>
        ) : (
          <Text style={st.hint} numberOfLines={1}>
            {hint}
          </Text>
        )}
      </View>

      <View style={st.grid}>
        <View style={st.row}>
          <Digit onKey={key} d="1" />
          <Digit onKey={key} d="2" />
          <Digit onKey={key} d="3" />
          <Pressable onPress={onHide} style={({ pressed }) => [st.key, st.side, pressed && st.pressed]} accessibilityRole="button" accessibilityLabel="Hide keypad">
            <Ionicons name="chevron-down" size={24} color="#C3CAD5" />
          </Pressable>
        </View>
        <View style={st.row}>
          <Digit onKey={key} d="4" />
          <Digit onKey={key} d="5" />
          <Digit onKey={key} d="6" />
          <Step onKey={key} spec={spec} dir={-1} />
        </View>
        <View style={st.row}>
          <Digit onKey={key} d="7" />
          <Digit onKey={key} d="8" />
          <Digit onKey={key} d="9" />
          <Step onKey={key} spec={spec} dir={1} />
        </View>
        <View style={st.row}>
          <Pressable
            onPress={() => spec.decimal && key({ dot: true })}
            disabled={!spec.decimal}
            style={({ pressed }) => [st.key, !spec.decimal && st.off, pressed && st.pressed]}
            accessibilityRole="button"
            accessibilityLabel="Decimal point"
          >
            <Text style={[st.digit, { fontWeight: '700' }, !spec.decimal && { color: '#4A5260' }]}>.</Text>
          </Pressable>
          <Digit onKey={key} d="0" />
          <Pressable onPress={() => key({ back: true })} style={({ pressed }) => [st.key, pressed && st.pressed]} accessibilityRole="button" accessibilityLabel="Delete">
            <Ionicons name="backspace-outline" size={26} color={C.text} />
          </Pressable>
          <Pressable
            onPress={() => {
              if (action.kind === 'go') haptic.tick();
              else haptic.tap();
              onAction();
            }}
            style={({ pressed }) => [st.key, st.side, { backgroundColor: action.kind === 'go' ? C.green : BLUE }, pressed && { opacity: 0.8 }]}
            accessibilityRole="button"
            accessibilityLabel={action.label}
          >
            {action.kind === 'go' ? <Ionicons name="checkmark" size={18} color={C.bg} /> : null}
            <Text style={{ color: action.kind === 'go' ? C.bg : '#FFFFFF', fontSize: action.kind === 'go' ? 15 : 18, fontWeight: '800' }} numberOfLines={1}>
              {action.label}
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

// The keys live out here, not inside Keypad: made inside, every redraw (the rest timer
// redraws once a second) swapped them for new ones, and a tap landing mid-swap was lost.
const Digit = React.memo(function Digit({ d, onKey }: { d: string; onKey: (k: Key) => void }) {
  return (
    <Pressable onPress={() => onKey({ digit: d })} style={({ pressed }) => [st.key, pressed && st.pressed]} accessibilityRole="button" accessibilityLabel={d}>
      <Text style={st.digit}>{d}</Text>
    </Pressable>
  );
});

const Step = React.memo(function Step({ dir, spec, onKey }: { dir: 1 | -1; spec: FieldSpec; onKey: (k: Key) => void }) {
  return (
    <Pressable
      onPress={() => onKey({ step: dir })}
      style={({ pressed }) => [st.key, st.side, pressed && st.pressed]}
      accessibilityRole="button"
      accessibilityLabel={`${dir > 0 ? 'Plus' : 'Minus'} ${spec.stepLabel} ${spec.stepUnit}`}
    >
      <Text style={st.stepNum}>
        {dir > 0 ? '+' : '−'}
        {spec.stepLabel}
        {spec.stepUnit ? <Text style={st.stepUnit}> {spec.stepUnit}</Text> : null}
      </Text>
    </Pressable>
  );
});

const FRESH: Typing = { buf: '', fresh: true };

/**
 * What you're typing, kept in a ref as well as state, so two quick taps in a row each build
 * on the one before (state alone only catches up on the next redraw).
 */
export function useKeyTyping() {
  const [typing, setTyping] = useState<Typing>(FRESH);
  const live = useRef({ typing: FRESH, value: 0 });
  return {
    typing,
    /** A box was opened: typing will replace its number. */
    start(value: number) {
      live.current = { typing: FRESH, value };
      setTyping(FRESH);
    },
    key(k: Key, spec: FieldSpec, save: (v: number) => void) {
      const r = press(live.current.typing, k, live.current.value, spec);
      live.current = { typing: r.typing, value: r.value };
      setTyping(r.typing);
      save(r.value);
    },
  };
}

/** A box that opens the keypad instead of the iPhone keyboard. */
export function KeyField({
  text,
  placeholder,
  active,
  dim,
  width,
  big,
  unit,
  onPress,
  label,
  fieldRef,
}: {
  text: string;
  placeholder: string;
  active: boolean;
  /** Old number waiting to be typed over, or a set that's done (no box). */
  dim?: 'old' | 'done';
  width?: number;
  big?: boolean;
  unit?: string;
  onPress: () => void;
  label: string;
  fieldRef?: (v: Host | null) => void;
}) {
  const shown = text || placeholder;
  const color = !text ? '#4A5260' : dim === 'old' && active ? '#6B7482' : C.text;
  return (
    <Pressable
      ref={fieldRef}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityValue={{ text: text || 'empty' }}
      style={[
        big ? st.fieldBig : st.field,
        width != null && { width },
        dim === 'done' && !active && { backgroundColor: 'transparent' },
        active && st.fieldOn,
      ]}
    >
      <Text style={[big ? st.fieldBigText : st.fieldText, { color }]} numberOfLines={1}>
        {shown}
      </Text>
      {active ? <View style={[st.caret, big && { height: 22 }]} /> : null}
      {unit ? <Text style={st.unit}>{unit}</Text> : null}
    </Pressable>
  );
}

const st = StyleSheet.create({
  pad: { backgroundColor: '#171B21', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#2A313B', paddingHorizontal: 8, paddingBottom: 6 },
  strip: { height: 40, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 6 },
  flow: { color: C.text, fontSize: 13, fontWeight: '700', letterSpacing: 0.4 },
  hint: { color: C.sub, fontSize: 12 },
  bigBox: { height: 46, paddingHorizontal: 14, borderRadius: 12, backgroundColor: '#16233A', borderWidth: 2, borderColor: OUTLINE, justifyContent: 'center' },
  bigText: { color: C.text, fontSize: 26, fontWeight: '700', fontVariant: ['tabular-nums'] },
  grid: { gap: 6 },
  row: { flexDirection: 'row', gap: 6 },
  key: { flex: 1, height: 52, borderRadius: 10, backgroundColor: '#2A303A', alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 4 },
  side: { flex: 0, width: 96, backgroundColor: '#222832' },
  off: { backgroundColor: '#1F242C' },
  pressed: { backgroundColor: '#3A424E' },
  digit: { color: C.text, fontSize: 24, fontWeight: '500' },
  stepNum: { color: C.text, fontSize: 18, fontWeight: '700' },
  stepUnit: { color: C.sub, fontSize: 13, fontWeight: '600' },
  field: { minHeight: 36, borderRadius: 10, backgroundColor: C.line, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 1, borderWidth: 2, borderColor: 'transparent' },
  fieldBig: { minHeight: 44, borderRadius: 10, backgroundColor: C.line, alignItems: 'center', flexDirection: 'row', gap: 2, paddingHorizontal: 10, borderWidth: 2, borderColor: 'transparent' },
  fieldOn: { backgroundColor: '#16233A', borderColor: OUTLINE },
  fieldText: { fontSize: 16, fontWeight: '600', fontVariant: ['tabular-nums'] },
  fieldBigText: { fontSize: 20, fontWeight: '600', fontVariant: ['tabular-nums'] },
  caret: { width: 2, height: 18, backgroundColor: OUTLINE },
  unit: { color: C.sub, fontSize: 12, fontWeight: '600', marginLeft: 4 },
});
