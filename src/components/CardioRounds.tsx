import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { defaultTrack, levelLabel } from '../library';
import { cardioText, clock, paceOf, paceText, parseTime } from '../logic';
import { Best, cardioPR } from '../progress';
import { C } from '../theme';
import type { Exercise, SetEntry } from '../types';
import Animated from 'react-native-reanimated';
import SwipeRow from './SwipeRow';
import { listEnter, listLayout } from '../motion';
import { Host, KeyField } from './Keypad';
import type { FieldKey } from '../keypad';

export type CardioKeypad = {
  isOn: (si: number, f: FieldKey) => boolean;
  /** Text for a box: what you're typing in the active one, else the saved number. */
  text: (si: number, f: FieldKey) => string;
  old: (si: number, f: FieldKey) => boolean;
  open: (si: number, f: FieldKey) => void;
  ref: (si: number, f: FieldKey) => (v: Host | null) => void;
};

const GOLD = '#E0AE45';

/**
 * A cardio exercise's rounds: time, plus distance, level and calories as the exercise logs them.
 * "Last time", today's pace, a PR badge, Done (live only) and "Add another round".
 * No rest timer: cardio doesn't take one.
 */
export default function CardioRounds({
  exercise,
  sets,
  previous,
  best,
  live,
  keysId,
  onSet,
  onDone,
  onAdd,
  onDelete,
  onSwipe,
  keypad,
}: {
  exercise?: Exercise;
  sets: SetEntry[];
  previous: SetEntry[];
  best: Best;
  live: boolean;
  keysId?: string;
  onSet: (si: number, patch: Partial<SetEntry>) => void;
  onDone?: (si: number) => void;
  onAdd: () => void;
  onDelete: (si: number) => void;
  onSwipe: (active: boolean) => void;
  /** Live workout: boxes open Lift's keypad instead of the iPhone one. */
  keypad?: CardioKeypad;
}) {
  const track = exercise?.track ?? defaultTrack(exercise?.equipment ?? 'treadmill');
  const level = levelLabel(exercise?.equipment);

  return (
    <View style={{ gap: 8, marginTop: 6 }}>
      {sets.map((s, si) => {
        const prev = previous[si] ?? previous[previous.length - 1];
        const pace = paceOf(s);
        const pr = live ? (s.done ? cardioPR(s, best) : null) : null;
        return (
          <Animated.View key={si} entering={listEnter} layout={listLayout}>
          <SwipeRow onDelete={() => onDelete(si)} onSwipe={onSwipe}>
            <View style={[st.round, s.done && { backgroundColor: C.greenDeep }]}>
              {sets.length > 1 ? <Text style={st.roundLabel}>ROUND {si + 1}</Text> : null}
              <View style={st.grid}>
                <Box label="TIME" unit="min" bare={!!keypad}>
                  {keypad ? kf(keypad, si, 'sec', 'Time', s.done, 'min') : <TimeInput seconds={s.seconds ?? 0} onChange={(v) => onSet(si, { seconds: v })} keysId={keysId} done={s.done} />}
                </Box>
                {track.distance ? (
                  <Box label="DISTANCE" unit="mi" bare={!!keypad}>
                    {keypad ? kf(keypad, si, 'mi', 'Distance in miles', s.done, 'mi') : <NumInput value={s.miles ?? 0} decimal max={200} onChange={(v) => onSet(si, { miles: v })} keysId={keysId} done={s.done} label="Distance in miles" />}
                  </Box>
                ) : null}
                {track.level ? (
                  <Box label={level.toUpperCase()} unit="" bare={!!keypad}>
                    {keypad ? kf(keypad, si, 'level', level, s.done, '') : <NumInput value={s.level ?? 0} decimal max={100} onChange={(v) => onSet(si, { level: v })} keysId={keysId} done={s.done} label={level} />}
                  </Box>
                ) : null}
                {track.calories ? (
                  <Box label="CALORIES" unit="cal" bare={!!keypad}>
                    {keypad ? kf(keypad, si, 'cal', 'Calories', s.done, 'cal') : <NumInput value={s.calories ?? 0} max={5000} onChange={(v) => onSet(si, { calories: v })} keysId={keysId} done={s.done} label="Calories" />}
                  </Box>
                ) : null}
              </View>

              <View style={st.last}>
                <Text style={{ color: '#6B7482', fontSize: 13 }} numberOfLines={1}>
                  {prev ? `Last time: ${cardioText(prev, level.toLowerCase())}${paceOf(prev) ? ` · ${paceText(paceOf(prev))}` : ''}` : 'First time on this one'}
                </Text>
              </View>

              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={{ color: C.sub, fontSize: 13 }}>{pace ? `Pace ${paceText(pace)}` : s.seconds ? clock(s.seconds) : ' '}</Text>
                  {pr ? (
                    <Text style={st.pr} accessibilityLabel={pr === 'pace' ? 'Fastest pace' : 'Longest distance'}>
                      {pr === 'pace' ? 'PR PACE' : 'PR DISTANCE'}
                    </Text>
                  ) : null}
                </View>
                {live && onDone ? (
                  <Pressable
                    onPress={() => onDone(si)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: s.done }}
                    accessibilityLabel={`Round ${si + 1} done`}
                    style={[st.done, s.done ? { backgroundColor: C.green } : { backgroundColor: C.line }]}
                  >
                    <Ionicons name="checkmark" size={16} color={s.done ? C.bg : C.sub} />
                    <Text style={{ color: s.done ? C.bg : C.text, fontWeight: '700', fontSize: 14 }}>Done</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          </SwipeRow>
          </Animated.View>
        );
      })}
      <Animated.View layout={listLayout}>
        <Pressable onPress={onAdd} style={st.add} accessibilityRole="button">
          <Ionicons name="add" size={18} color={C.text} />
          <Text style={{ color: C.text, fontSize: 15, fontWeight: '600' }}>Add another round</Text>
        </Pressable>
      </Animated.View>
    </View>
  );
}

/** A keypad box filling its row in the cardio grid. */
function kf(k: CardioKeypad, si: number, f: FieldKey, label: string, done: boolean, unit: string) {
  return (
    <View>
      <KeyField
        unit={unit}
        big
        text={k.text(si, f)}
        placeholder={f === 'sec' ? '0:00' : '—'}
        active={k.isOn(si, f)}
        dim={k.old(si, f) ? 'old' : done ? 'done' : undefined}
        onPress={() => k.open(si, f)}
        label={`Round ${si + 1} ${label}`}
        fieldRef={k.ref(si, f)}
      />
    </View>
  );
}

function Box({ label, unit, children, bare }: { label: string; unit: string; children: React.ReactNode; bare?: boolean }) {
  if (bare)
    return (
      <View style={{ width: '48%', gap: 4 }}>
        <Text style={st.boxLabel}>{label}</Text>
        {children}
      </View>
    );
  return (
    <View style={{ width: '48%', gap: 4 }}>
      <Text style={st.boxLabel}>{label}</Text>
      <View style={st.box}>
        {children}
        {unit ? <Text style={{ color: C.sub, fontSize: 12, fontWeight: '600' }}>{unit}</Text> : null}
      </View>
    </View>
  );
}

function TimeInput({ seconds, onChange, keysId, done }: { seconds: number; onChange: (v: number) => void; keysId?: string; done: boolean }) {
  const [focused, setFocused] = useState(false);
  const [text, setText] = useState('');
  return (
    <TextInput
      accessibilityLabel="Time, in minutes"
      inputAccessoryViewID={keysId}
      value={focused ? text : seconds ? clock(seconds) : ''}
      onFocus={() => {
        setFocused(true);
        setText('');
      }}
      onBlur={() => setFocused(false)}
      onChangeText={(t) => {
        const clean = t.replace(/[^0-9]/g, '').slice(0, 5);
        setText(clean);
        onChange(parseTime(clean));
      }}
      keyboardType="number-pad"
      placeholder="0:00"
      placeholderTextColor="#4A5260"
      style={[st.input, done && { color: C.text }]}
    />
  );
}

function NumInput({ value, onChange, decimal = false, max, keysId, label }: { value: number; onChange: (v: number) => void; decimal?: boolean; max: number; keysId?: string; done: boolean; label: string }) {
  const shown = value ? String(value) : '';
  const [text, setText] = useState(shown);
  useEffect(() => {
    if ((parseFloat(text) || 0) !== value) setText(shown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <TextInput
      accessibilityLabel={label}
      inputAccessoryViewID={keysId}
      value={text}
      onChangeText={(t) => {
        const clean = decimal ? t.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1') : t.replace(/[^0-9]/g, '');
        setText(clean);
        onChange(Math.min(max, parseFloat(clean) || 0));
      }}
      keyboardType={decimal ? 'decimal-pad' : 'number-pad'}
      selectTextOnFocus
      placeholder="—"
      placeholderTextColor="#4A5260"
      style={st.input}
      maxLength={6}
    />
  );
}


const st = StyleSheet.create({
  round: { gap: 8, padding: 10, borderRadius: 12, backgroundColor: C.card },
  roundLabel: { color: C.sub, fontSize: 11, fontWeight: '800', letterSpacing: 0.8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 8 },
  boxLabel: { color: C.sub, fontSize: 12, fontWeight: '700', letterSpacing: 0.6 },
  box: { flexDirection: 'row', alignItems: 'baseline', gap: 4, backgroundColor: C.line, borderRadius: 10, paddingHorizontal: 12, minHeight: 44 },
  input: { flex: 1, color: C.text, fontSize: 20, fontWeight: '600', paddingVertical: 8, fontVariant: ['tabular-nums'] },
  last: { paddingVertical: 7, paddingHorizontal: 10, backgroundColor: '#13171D', borderRadius: 10 },
  pr: { color: C.bg, backgroundColor: GOLD, fontSize: 11, fontWeight: '900', borderRadius: 4, paddingHorizontal: 5, overflow: 'hidden' },
  done: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 14, borderRadius: 10 },
  add: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 40, borderRadius: 12, backgroundColor: C.line, marginTop: 2 },
});
