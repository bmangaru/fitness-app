import { Ionicons } from '@expo/vector-icons';
import React, { useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Nav } from '../../App';
import ExercisePicker from '../components/ExercisePicker';
import MedalPopup from '../components/MedalPopup';
import MuscleBadge from '../components/MuscleIcon';
import SwipeRow from '../components/SwipeRow';
import { Button, Card, Chip, SectionLabel, TopBar } from '../components/ui';
import * as haptic from '../haptics';
import { clock, counts, dayLabel, filled, fmt, newId, previousFor, startingSets } from '../logic';
import { addWorkout, bestsFor, Earned } from '../progress';
import { defaultTrack, isCardio, levelLabel } from '../library';
import Keypad, { Host, KeyField, useKeyTyping } from '../components/Keypad';
import { FIELDS, FieldKey, Key, typedText } from '../keypad';
import Animated from 'react-native-reanimated';
import CardioRounds from '../components/CardioRounds';
import { keypadIn, keypadOut, listEnter, listExit, listLayout } from '../motion';
import { useData } from '../store';
import { C } from '../theme';
import type { SetEntry, WorkoutExercise } from '../types';

const MINUTES = [30, 45, 60, 75, 90];
const MAX_DAYS_BACK = 90;

/**
 * "Add a past workout", for when you trained without your phone. It counts for workouts,
 * streaks, volume and time, but can never set a personal record.
 */
export default function PastWorkoutScreen({ nav }: { nav: Nav }) {
  const { data, update } = useData();
  const [daysBack, setDaysBack] = useState(1);
  const [name, setName] = useState('Workout');
  const [routineId, setRoutineId] = useState<string | null>(null);
  const [minutes, setMinutes] = useState(60);
  const [note, setNote] = useState('');
  const [exercises, setExercises] = useState<WorkoutExercise[]>([]);
  const [picking, setPicking] = useState(false);
  const [scrollOn, setScrollOn] = useState(true);
  const [celebrate, setCelebrate] = useState<{ medals: Earned[]; id: string } | null>(null);
  const [focus, setFocus] = useState<{ ei: number; si: number; f: FieldKey } | null>(null);
  const keys = useKeyTyping();
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const contentRef = useRef<Host>(null);
  const fieldRefs = useRef(new Map<string, Host>());

  const today = new Date();
  const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() - daysBack, 12);

  const fill = (ids: string[]) => ids.map((id) => ({ exerciseId: id, sets: startingSets(previousFor(data.workouts, id), isCardio(data.exercises.find((e) => e.id === id))) }));
  const pickRoutine = (id: string | null) => {
    setRoutineId(id);
    const r = data.routines.find((x) => x.id === id);
    setName(r?.name ?? 'Workout');
    setExercises(r ? fill(r.exerciseIds.filter((x) => data.exercises.some((e) => e.id === x))) : []);
  };

  const editSet = (ei: number, si: number, patch: Partial<SetEntry>) =>
    setExercises((list) => list.map((ex, i) => (i !== ei ? ex : { ...ex, sets: ex.sets.map((s, j) => (j === si ? { ...s, ...patch } : s)) })));

  // ---------------- Keypad (no rest step: nothing to time on a past workout) ----------------

  const here = focus && exercises[focus.ei]?.sets[focus.si] ? focus : null;
  const exOf = (ei: number) => data.exercises.find((e) => e.id === exercises[ei]?.exerciseId);

  const flowFor = (ei: number): FieldKey[] => {
    const ex = exOf(ei);
    if (!isCardio(ex)) return ['w', 'r'];
    const t = ex?.track ?? defaultTrack(ex?.equipment ?? 'treadmill');
    return ['sec', ...(t.distance ? (['mi'] as const) : []), ...(t.level ? (['level'] as const) : []), ...(t.calories ? (['cal'] as const) : [])];
  };
  const KEY_OF = { w: 'weight', r: 'reps', sec: 'seconds', mi: 'miles', level: 'level', cal: 'calories' } as const;
  const valueAt = (ei: number, si: number, f: FieldKey) => {
    const s = exercises[ei]?.sets[si];
    return f === 'rest' || !s ? 0 : (s[KEY_OF[f]] ?? 0);
  };
  const show = (f: FieldKey, v: number) => (f === 'sec' ? clock(v) : f === 'cal' || f === 'r' ? String(Math.round(v)) : fmt(v));

  const openField = (ei: number, si: number, f: FieldKey) => {
    const moved = !here || here.ei !== ei || here.si !== si;
    setFocus({ ei, si, f });
    keys.start(valueAt(ei, si, f));
    if (moved)
      setTimeout(() => {
        const target = fieldRefs.current.get(`${ei}:${si}:${f}`);
        if (target && contentRef.current)
          target.measureLayout(contentRef.current, (_x, y) => scroll.current?.scrollTo({ y: Math.max(0, y - 150), animated: true }), () => {});
      }, 80);
  };

  const onKey = (k: Key) => {
    if (!here || here.f === 'rest') return;
    const { ei, si, f } = here;
    keys.key(k, FIELDS[f], (v) => editSet(ei, si, { [KEY_OF[f]]: v } as Partial<SetEntry>));
  };

  const onAction = () => {
    if (!here) return;
    const flow = flowFor(here.ei);
    const at = flow.indexOf(here.f);
    if (at < flow.length - 1) return openField(here.ei, here.si, flow[at + 1]);
    // Next set, then the next exercise's first set; after the very last box, close.
    if (here.si + 1 < exercises[here.ei].sets.length) return openField(here.ei, here.si + 1, flow[0]);
    for (let e = here.ei + 1; e < exercises.length; e++) if (exercises[e].sets.length) return openField(e, 0, flowFor(e)[0]);
    setFocus(null);
  };

  const isLast = () => {
    if (!here) return false;
    const flow = flowFor(here.ei);
    if (flow.indexOf(here.f) < flow.length - 1 || here.si + 1 < exercises[here.ei].sets.length) return false;
    return !exercises.slice(here.ei + 1).some((e) => e.sets.length);
  };

  const fieldText = (ei: number, si: number, f: FieldKey) => {
    const v = valueAt(ei, si, f);
    if (here && here.ei === ei && here.si === si && here.f === f) return typedText(keys.typing, v, FIELDS[f], (n) => show(f, n));
    return v ? show(f, v) : '';
  };
  const isOn = (ei: number, si: number, f: FieldKey) => !!here && here.ei === ei && here.si === si && here.f === f;
  const isOld = (ei: number, si: number, f: FieldKey) => isOn(ei, si, f) && keys.typing.fresh && !!valueAt(ei, si, f);
  const refFor = (key: string) => (v: Host | null) => {
    if (v) fieldRefs.current.set(key, v);
    else fieldRefs.current.delete(key);
  };

  const removeSet = (ei: number, si: number) => {
    haptic.thud();
    setFocus(null);
    setExercises((l) => l.map((x, i) => (i !== ei ? x : { ...x, sets: x.sets.filter((_, j) => j !== si) })));
  };

  const goToWorkout = (id: string) => {
    nav.home('history');
    nav.open({ name: 'workout', id });
  };

  if (celebrate) return <MedalPopup medals={celebrate.medals} onClose={() => goToWorkout(celebrate.id)} onSeeMedals={() => { nav.home('history'); nav.open({ name: 'medals' }); }} />;

  const save = () => {
    const cleaned = exercises.map((ex) => ({ ...ex, sets: ex.sets.filter(filled).map((s) => ({ ...s, done: true })) })).filter((ex) => ex.sets.some(counts));
    if (!cleaned.length) {
      haptic.warn();
      return Alert.alert('Add a set first', 'Fill in at least one set (weight and reps) or cardio round (time).');
    }
    const w = { id: newId(), name: name.trim() || 'Workout', routineId, startedAt: day.getTime(), finishedAt: day.getTime() + minutes * 60000, note: note.trim(), exercises: cleaned, manual: true };
    haptic.success();
    const r = addWorkout(data, w);
    update(() => r.data);
    if (r.newlyEarned.length) setCelebrate({ medals: r.newlyEarned, id: w.id });
    else goToWorkout(w.id);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top', 'bottom']}>
      <TopBar onBack={() => nav.back()} title="Add a past workout" />
      <ScrollView ref={scroll} scrollEnabled={scrollOn} contentContainerStyle={{ padding: 20, paddingTop: 4, paddingBottom: 40 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
        <View ref={contentRef} style={{ gap: 18 }}>
        <Card style={{ padding: 6, flexDirection: 'row', alignItems: 'center' }}>
          <Pressable onPress={() => setDaysBack((d) => Math.min(MAX_DAYS_BACK, d + 1))} hitSlop={6} style={st.arrow} accessibilityLabel="Day before">
            <Ionicons name="chevron-back" size={22} color={C.text} />
          </Pressable>
          <View style={{ flex: 1, alignItems: 'center' }}>
            <Text style={{ color: C.text, fontSize: 17, fontWeight: '700' }}>{dayLabel(day.getTime())}</Text>
            <Text style={{ color: C.sub, fontSize: 12 }}>{daysBack === 0 ? 'Today' : daysBack === 1 ? 'Yesterday' : `${daysBack} days ago`}</Text>
          </View>
          <Pressable onPress={() => setDaysBack((d) => Math.max(0, d - 1))} disabled={daysBack === 0} hitSlop={6} style={st.arrow} accessibilityLabel="Day after">
            <Ionicons name="chevron-forward" size={22} color={daysBack === 0 ? '#3A424E' : C.text} />
          </Pressable>
        </Card>

        <View style={{ gap: 8 }}>
          <SectionLabel>Workout</SectionLabel>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {data.routines.map((r) => (
              <Chip key={r.id} label={r.name} selected={routineId === r.id} onPress={() => pickRoutine(r.id)} />
            ))}
            <Chip label="Other" selected={routineId === null} onPress={() => pickRoutine(null)} />
          </View>
        </View>

        <View style={{ gap: 8 }}>
          <SectionLabel>How long</SectionLabel>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {MINUTES.map((m) => (
              <Chip key={m} label={m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60}` : ''}`} selected={minutes === m} onPress={() => setMinutes(m)} />
            ))}
          </View>
        </View>

        {exercises.map((we, ei) => {
          const ex = data.exercises.find((e) => e.id === we.exerciseId);
          const copy = exercises.slice(0, ei).filter((x) => x.exerciseId === we.exerciseId).length;
          return (
            <Animated.View key={`${we.exerciseId}-${copy}`} entering={listEnter} exiting={listExit} layout={listLayout} style={st.card}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 6 }}>
                <MuscleBadge muscle={ex?.muscle ?? 'other'} />
                <Text style={{ flex: 1, color: C.text, fontSize: 17, fontWeight: '700' }} numberOfLines={1}>
                  {ex?.name ?? 'Exercise'}
                </Text>
                <Pressable onPress={() => { setFocus(null); setExercises((l) => l.filter((_, i) => i !== ei)); }} hitSlop={8} accessibilityLabel={`Remove ${ex?.name}`}>
                  <Ionicons name="close" size={20} color={C.sub} />
                </Pressable>
              </View>
              {isCardio(ex) ? (
                <CardioRounds
                  exercise={ex}
                  sets={we.sets}
                  previous={previousFor(data.workouts, we.exerciseId)}
                  best={bestsFor(data.workouts, we.exerciseId)}
                  live={false}
                  keypad={{
                    isOn: (si, f) => isOn(ei, si, f),
                    text: (si, f) => fieldText(ei, si, f),
                    old: (si, f) => isOld(ei, si, f),
                    open: (si, f) => openField(ei, si, f),
                    ref: (si, f) => refFor(`${ei}:${si}:${f}`),
                  }}
                  onSet={(si, patch) => editSet(ei, si, patch)}
                  onAdd={() => setExercises((l) => l.map((x, i) => (i !== ei ? x : { ...x, sets: [...x.sets, { ...(x.sets[x.sets.length - 1] ?? { weight: 0, reps: 0, seconds: 0 }), done: false }] })))}
                  onDelete={(si) => removeSet(ei, si)}
                  onSwipe={(a) => setScrollOn(!a)}
                />
              ) : (
              <>
              <View style={{ flexDirection: 'row', paddingHorizontal: 4 }}>
                <Text style={[st.head, { width: 40 }]}>SET</Text>
                <Text style={[st.head, { flex: 1, textAlign: 'center' }]}>LBS</Text>
                <Text style={[st.head, { flex: 1, textAlign: 'center' }]}>REPS</Text>
              </View>
              {we.sets.map((s, si) => (
                <Animated.View key={si} entering={listEnter} layout={listLayout}>
                <SwipeRow
                  onSwipe={(a) => setScrollOn(!a)}
                  onDelete={() => removeSet(ei, si)}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44, paddingHorizontal: 4 }}>
                    <Text style={{ width: 40, color: C.text, fontWeight: '700' }}>{si + 1}</Text>
                    {(['w', 'r'] as const).map((f) => (
                      <View key={f} style={{ flex: 1, alignItems: 'center' }}>
                        <KeyField
                          width={80}
                          text={fieldText(ei, si, f)}
                          placeholder="0"
                          active={isOn(ei, si, f)}
                          dim={isOld(ei, si, f) ? 'old' : undefined}
                          onPress={() => openField(ei, si, f)}
                          label={`Set ${si + 1} ${f === 'w' ? 'pounds' : 'reps'}`}
                          fieldRef={refFor(`${ei}:${si}:${f}`)}
                        />
                      </View>
                    ))}
                  </View>
                </SwipeRow>
                </Animated.View>
              ))}
              <Pressable
                onPress={() => {
                  haptic.tap();
                  setExercises((l) => l.map((x, i) => (i !== ei ? x : { ...x, sets: [...x.sets, { ...(x.sets[x.sets.length - 1] ?? { weight: 0, reps: 0 }), done: false }] })));
                }}
                style={st.addSet}
              >
                <Ionicons name="add" size={18} color={C.text} />
                <Text style={{ color: C.text, fontSize: 15, fontWeight: '600' }}>Add set</Text>
              </Pressable>
              </>
              )}
            </Animated.View>
          );
        })}

        <Button label="Add exercises" kind="secondary" onPress={() => { setFocus(null); setPicking(true); }} />

        <View style={{ gap: 8 }}>
          <SectionLabel>Note (optional)</SectionLabel>
          <TextInput onFocus={() => setFocus(null)} value={note} onChangeText={setNote} placeholder="How did it go?" placeholderTextColor="#6B7482" multiline style={{ backgroundColor: C.card, color: C.text, fontSize: 16, borderRadius: 14, padding: 14, minHeight: 70, textAlignVertical: 'top' }} />
        </View>

        <Text style={{ color: C.sub, fontSize: 13, lineHeight: 18, marginHorizontal: 4 }}>
          A past workout counts toward your week, streak, volume and medals. It can’t set personal records, since those need sets logged as you go.
        </Text>
        <Button label="Save workout" kind="go" onPress={save} />
        </View>
      </ScrollView>

      {here
        ? (() => {
            const ex = exOf(here.ei);
            const cardio = isCardio(ex);
            const lvl = levelLabel(ex?.equipment);
            const flow = flowFor(here.ei);
            return (
              <Animated.View key="keypad" entering={keypadIn} exiting={keypadOut}>
              <Keypad
                spec={FIELDS[here.f]}
                title={`${cardio ? 'ROUND' : 'SET'} ${here.si + 1} · `}
                flow={flow.map((f) => ({ label: f === 'level' ? lvl.toUpperCase() : FIELDS[f].label, on: f === here.f }))}
                hint={here.f === 'sec' ? '2030 = 20:30' : ex?.name ?? ''}
                action={isLast() ? { label: 'Done', kind: 'go' } : { label: 'Next', kind: 'next' }}
                onKey={onKey}
                onAction={onAction}
                onHide={() => setFocus(null)}
              />
              </Animated.View>
            );
          })()
        : null}

      <ExercisePicker
        visible={picking}
        exclude={exercises.map((e) => e.exerciseId)}
        onClose={() => setPicking(false)}
        onPick={(ids) => {
          setPicking(false);
          setExercises((l) => [...l, ...fill(ids)]);
        }}
      />
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  arrow: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  card: { backgroundColor: C.card, borderRadius: 18, padding: 14, gap: 4 },
  head: { color: C.sub, fontSize: 12, fontWeight: '700', letterSpacing: 0.6 },
  input: { backgroundColor: C.line, color: C.text, fontSize: 16, fontWeight: '600', textAlign: 'center', borderRadius: 10, paddingVertical: 7, width: 80 },
  addSet: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 40, borderRadius: 12, backgroundColor: C.line, marginTop: 8 },
});
