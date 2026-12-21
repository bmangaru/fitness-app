import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Alert, InputAccessoryView, Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Nav } from '../../App';
import ExercisePicker from '../components/ExercisePicker';
import MedalPopup from '../components/MedalPopup';
import MuscleBadge from '../components/MuscleIcon';
import SwipeRow from '../components/SwipeRow';
import { Button, Card, Chip, SectionLabel, TopBar } from '../components/ui';
import * as haptic from '../haptics';
import { counts, dayLabel, filled, newId, previousFor, startingSets } from '../logic';
import { addWorkout, bestsFor, Earned } from '../progress';
import { isCardio } from '../library';
import CardioRounds from '../components/CardioRounds';
import { useData } from '../store';
import { C } from '../theme';
import type { SetEntry, WorkoutExercise } from '../types';

const KEYS_ID = 'lift-past-keys';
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
      <ScrollView scrollEnabled={scrollOn} contentContainerStyle={{ padding: 20, paddingTop: 4, paddingBottom: 40, gap: 18 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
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
          return (
            <View key={`${we.exerciseId}-${ei}`} style={st.card}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 6 }}>
                <MuscleBadge muscle={ex?.muscle ?? 'other'} />
                <Text style={{ flex: 1, color: C.text, fontSize: 17, fontWeight: '700' }} numberOfLines={1}>
                  {ex?.name ?? 'Exercise'}
                </Text>
                <Pressable onPress={() => setExercises((l) => l.filter((_, i) => i !== ei))} hitSlop={8} accessibilityLabel={`Remove ${ex?.name}`}>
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
                  keysId={KEYS_ID}
                  onSet={(si, patch) => editSet(ei, si, patch)}
                  onAdd={() => setExercises((l) => l.map((x, i) => (i !== ei ? x : { ...x, sets: [...x.sets, { ...(x.sets[x.sets.length - 1] ?? { weight: 0, reps: 0, seconds: 0 }), done: false }] })))}
                  onDelete={(si) => {
                    haptic.thud();
                    setExercises((l) => l.map((x, i) => (i !== ei ? x : { ...x, sets: x.sets.filter((_, j) => j !== si) })));
                  }}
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
                <SwipeRow
                  key={si}
                  onSwipe={(a) => setScrollOn(!a)}
                  onDelete={() => {
                    haptic.thud();
                    setExercises((l) => l.map((x, i) => (i !== ei ? x : { ...x, sets: x.sets.filter((_, j) => j !== si) })));
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44, paddingHorizontal: 4 }}>
                    <Text style={{ width: 40, color: C.text, fontWeight: '700' }}>{si + 1}</Text>
                    <Num value={s.weight} decimal onChange={(v) => editSet(ei, si, { weight: v })} label={`Set ${si + 1} pounds`} />
                    <Num value={s.reps} onChange={(v) => editSet(ei, si, { reps: v })} label={`Set ${si + 1} reps`} />
                  </View>
                </SwipeRow>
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
            </View>
          );
        })}

        <Button label="Add exercises" kind="secondary" onPress={() => setPicking(true)} />

        <View style={{ gap: 8 }}>
          <SectionLabel>Note (optional)</SectionLabel>
          <TextInput value={note} onChangeText={setNote} placeholder="How did it go?" placeholderTextColor="#6B7482" multiline style={{ backgroundColor: C.card, color: C.text, fontSize: 16, borderRadius: 14, padding: 14, minHeight: 70, textAlignVertical: 'top' }} />
        </View>

        <Text style={{ color: C.sub, fontSize: 13, lineHeight: 18, marginHorizontal: 4 }}>
          A past workout counts toward your week, streak, volume and medals. It can’t set personal records, since those need sets logged as you go.
        </Text>
        <Button label="Save workout" kind="go" onPress={save} />
      </ScrollView>

      <InputAccessoryView nativeID={KEYS_ID} backgroundColor="#1A1F27">
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', height: 46, alignItems: 'center', paddingHorizontal: 16 }}>
          <Pressable onPress={() => Keyboard.dismiss()} hitSlop={8}>
            <Text style={{ color: C.blue, fontSize: 17, fontWeight: '700' }}>Done</Text>
          </Pressable>
        </View>
      </InputAccessoryView>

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

function Num({ value, onChange, decimal = false, label }: { value: number; onChange: (v: number) => void; decimal?: boolean; label: string }) {
  const shown = value ? String(value) : '';
  const [text, setText] = useState(shown);
  useEffect(() => {
    if ((parseFloat(text) || 0) !== value) setText(shown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <TextInput
        accessibilityLabel={label}
        inputAccessoryViewID={KEYS_ID}
        value={text}
        onChangeText={(t) => {
          const clean = decimal ? t.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1') : t.replace(/[^0-9]/g, '');
          setText(clean);
          onChange(Math.min(decimal ? 2000 : 999, parseFloat(clean) || 0));
        }}
        keyboardType={decimal ? 'decimal-pad' : 'number-pad'}
        selectTextOnFocus
        placeholder="0"
        placeholderTextColor="#4A5260"
        style={st.input}
        maxLength={decimal ? 6 : 3}
      />
    </View>
  );
}

const st = StyleSheet.create({
  arrow: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  card: { backgroundColor: C.card, borderRadius: 18, padding: 14, gap: 4 },
  head: { color: C.sub, fontSize: 12, fontWeight: '700', letterSpacing: 0.6 },
  input: { backgroundColor: C.line, color: C.text, fontSize: 16, fontWeight: '600', textAlign: 'center', borderRadius: 10, paddingVertical: 7, width: 80 },
  addSet: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 40, borderRadius: 12, backgroundColor: C.line, marginTop: 8 },
});
