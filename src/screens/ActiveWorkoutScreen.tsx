import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useMemo, useState } from 'react';
import { ActionSheetIOS, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Nav } from '../../App';
import { isMusicAvailable } from '../../modules/suite-music';
import ExercisePicker from '../components/ExercisePicker';
import { MiniPlayer } from '../components/NowPlaying';
import { Button, GroupBadge, IconButton, Pill } from '../components/ui';
import { useNow } from '../hooks';
import { bestFor, checkSet, clock, counts, dayLabel, fmt, nextSet, previousFor, startingSets, unfinishedSets } from '../logic';
import { useMusic } from '../music';
import { cancelRestEnd, scheduleRestEnd } from '../rest';
import { useData } from '../store';
import { C } from '../theme';
import type { Data, Exercise, Rest, SetEntry, Workout } from '../types';

const REST_CHOICES = [45, 60, 90, 120, 150, 180, 240, 300];

export default function ActiveWorkoutScreen({ nav }: { nav: Nav }) {
  const { data, update } = useData();
  const w = data.active;
  const now = useNow(250, !!w);
  const [picking, setPicking] = useState(false);
  const music = useMusic(isMusicAvailable);
  const playlist = data.settings.playlistName;

  // Rest finished while the app was open: a buzz, and the bar goes away.
  // (The notification covers the locked phone and other apps.)
  useEffect(() => {
    if (data.rest && now >= data.rest.endsAt) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      update((d) => ({ ...d, rest: null }));
    }
  }, [now, data.rest, update]);

  if (!w) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: C.bg, padding: 20, gap: 16 }}>
        <Text style={{ color: C.text, fontSize: 20, fontWeight: '700' }}>No workout in progress</Text>
        <Button label="Back" kind="secondary" onPress={() => nav.home()} />
      </SafeAreaView>
    );
  }

  /** Changes the workout in progress. `keepRest: false` clears the rest bar (set positions moved). */
  const edit = (fn: (w: Workout, d: Data) => Workout, keepRest = true) =>
    update((d) => (d.active ? { ...d, active: fn(d.active, d), rest: keepRest ? d.rest : null } : d));

  const editSet = (ei: number, si: number, patch: Partial<SetEntry>) =>
    edit((w) => ({
      ...w,
      exercises: w.exercises.map((ex, i) => (i !== ei ? ex : { ...ex, sets: ex.sets.map((s, j) => (j === si ? { ...s, ...patch } : s)) })),
    }));

  const exerciseOf = (id: string) => data.exercises.find((e) => e.id === id);
  const restFor = (e?: Exercise) => e?.restSec ?? data.settings.restSec;

  const startRest = (ei: number, si: number) => {
    const ex = exerciseOf(w.exercises[ei].exerciseId);
    const sec = restFor(ex);
    if (sec <= 0) return;
    const rest: Rest = { exerciseIndex: ei, setIndex: si, endsAt: Date.now() + sec * 1000, totalSec: sec };
    update((d) => ({ ...d, rest }));
    scheduleRestEnd(sec, ex?.name ?? 'Next', si + 2);
  };

  const stopRest = () => {
    update((d) => ({ ...d, rest: null }));
    cancelRestEnd();
  };

  const nudgeRest = (sec: number) => {
    const r = data.rest;
    if (!r) return;
    const endsAt = Math.max(Date.now() + 1000, r.endsAt + sec * 1000);
    update((d) => ({ ...d, rest: d.rest ? { ...d.rest, endsAt, totalSec: Math.max(d.rest.totalSec, Math.round((endsAt - Date.now()) / 1000)) } : null }));
    const ex = exerciseOf(w.exercises[r.exerciseIndex]?.exerciseId);
    scheduleRestEnd((endsAt - Date.now()) / 1000, ex?.name ?? 'Next', r.setIndex + 2);
  };

  const tick = (ei: number, si: number) => {
    const set = w.exercises[ei].sets[si];
    if (set.done) {
      editSet(ei, si, { done: false, doneAt: undefined });
      if (data.rest?.exerciseIndex === ei && data.rest.setIndex === si) stopRest();
      return;
    }
    if (set.reps <= 0) {
      Alert.alert('Add your reps first', 'Type how many reps you did, then tap ✓.');
      return;
    }
    const markDone = (s: SetEntry) => {
      editSet(ei, si, { ...s, done: true, doneAt: Date.now() });
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      startRest(ei, si);
    };
    const { heaviest } = bestFor(data.workouts, w.exercises[ei].exerciseId);
    const warn = checkSet(set, heaviest);
    if (!warn) return markDone(set);
    const buttons: any[] = [{ text: 'Cancel', style: 'cancel' }];
    if (warn.swapped) buttons.push({ text: `${fmt(warn.swapped.weight)} lb × ${fmt(warn.swapped.reps)}`, onPress: () => markDone(warn.swapped!) });
    buttons.push({ text: warn.swapped ? `${fmt(set.weight)} lb × ${set.reps}` : 'Yes, keep it', onPress: () => markDone(set) });
    Alert.alert('Check this set', warn.message, buttons);
  };

  const addSet = (ei: number) =>
    edit((w, d) => ({
      ...w,
      exercises: w.exercises.map((ex, i) => (i !== ei ? ex : { ...ex, sets: [...ex.sets, nextSet(ex.sets, previousFor(d.workouts, ex.exerciseId))] })),
    }));

  const removeSet = (ei: number, si: number) =>
    Alert.alert(`Delete set ${si + 1}?`, undefined, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          cancelRestEnd();
          edit((w) => ({ ...w, exercises: w.exercises.map((ex, i) => (i !== ei ? ex : { ...ex, sets: ex.sets.filter((_, j) => j !== si) })) }), false);
        },
      },
    ]);

  const addExercises = (ids: string[]) => {
    setPicking(false);
    edit((w, d) => ({ ...w, exercises: [...w.exercises, ...ids.map((id) => ({ exerciseId: id, sets: startingSets(previousFor(d.workouts, id)) }))] }));
  };

  const moveExercise = (ei: number, by: number) =>
    edit((w) => {
      const list = [...w.exercises];
      const j = ei + by;
      if (j < 0 || j >= list.length) return w;
      [list[ei], list[j]] = [list[j], list[ei]];
      return { ...w, exercises: list };
    }, false);

  const removeExercise = (ei: number) =>
    Alert.alert(`Remove ${exerciseOf(w.exercises[ei].exerciseId)?.name ?? 'exercise'}?`, 'Its sets in this workout will be removed.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          cancelRestEnd();
          edit((w) => ({ ...w, exercises: w.exercises.filter((_, i) => i !== ei) }), false);
        },
      },
    ]);

  const editExercise = (id: string, patch: Partial<Exercise>) =>
    update((d) => ({ ...d, exercises: d.exercises.map((e) => (e.id === id ? { ...e, ...patch } : e)) }));

  const exerciseMenu = (ei: number) => {
    const ex = exerciseOf(w.exercises[ei].exerciseId);
    if (!ex) return;
    const options = ['Edit cue', `Rest time (${clock(restFor(ex))})`, 'Move up', 'Move down', 'Remove from workout', 'Cancel'];
    ActionSheetIOS.showActionSheetWithOptions(
      { title: ex.name, options, destructiveButtonIndex: 4, cancelButtonIndex: 5, userInterfaceStyle: 'dark' },
      (i) => {
        if (i === 0) Alert.prompt('Cue', `Shown under ${ex.name} every time.`, (t) => editExercise(ex.id, { cue: t.trim() }), 'plain-text', ex.cue);
        if (i === 1) restMenu(ex);
        if (i === 2) moveExercise(ei, -1);
        if (i === 3) moveExercise(ei, 1);
        if (i === 4) removeExercise(ei);
      },
    );
  };

  const restMenu = (ex: Exercise) => {
    const labels = [`Default (${clock(data.settings.restSec)})`, ...REST_CHOICES.map(clock), 'No timer', 'Cancel'];
    ActionSheetIOS.showActionSheetWithOptions(
      { title: `Rest after each ${ex.name} set`, options: labels, cancelButtonIndex: labels.length - 1, userInterfaceStyle: 'dark' },
      (i) => {
        if (i === 0) editExercise(ex.id, { restSec: null });
        else if (i <= REST_CHOICES.length) editExercise(ex.id, { restSec: REST_CHOICES[i - 1] });
        else if (i === REST_CHOICES.length + 1) editExercise(ex.id, { restSec: 0 });
      },
    );
  };

  const rename = () => Alert.prompt('Workout name', undefined, (t) => t.trim() && edit((w) => ({ ...w, name: t.trim() })), 'plain-text', w.name);

  const finish = () => {
    const doneCount = w.exercises.reduce((n, ex) => n + ex.sets.filter(counts).length, 0);
    const open = unfinishedSets(w);
    if (!doneCount && !open) {
      Alert.alert('Nothing logged yet', 'Tick at least one set to save this workout.', [
        { text: 'Keep going', style: 'cancel' },
        { text: 'Cancel workout', style: 'destructive', onPress: cancelWorkout },
      ]);
      return;
    }
    if (!open) return nav.open({ name: 'finish', unfinished: 'discard' });
    const buttons: any[] = [{ text: 'Tick them and finish', onPress: () => nav.open({ name: 'finish', unfinished: 'complete' }) }];
    // Dropping them only makes sense when something else was ticked.
    if (doneCount) buttons.push({ text: 'Drop them and finish', style: 'destructive', onPress: () => nav.open({ name: 'finish', unfinished: 'discard' }) });
    buttons.push({ text: 'Keep going', style: 'cancel' });
    Alert.alert('Finish workout?', `${open} set${open > 1 ? 's are' : ' is'} filled in but not ticked.`, buttons);
  };

  function cancelWorkout() {
    cancelRestEnd();
    update((d) => ({ ...d, active: null, rest: null }));
    nav.home();
  }

  const confirmCancel = () =>
    Alert.alert('Cancel this workout?', 'Nothing from it will be saved.', [
      { text: 'Keep going', style: 'cancel' },
      { text: 'Cancel workout', style: 'destructive', onPress: cancelWorkout },
    ]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top', 'bottom']}>
      <View style={st.top}>
        <IconButton name="chevron-down" label="Minimize" onPress={() => nav.back()} />
        <Text style={st.clock}>{clock((now - w.startedAt) / 1000)}</Text>
        <Pill label="Finish" onPress={finish} />
      </View>

      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 4, paddingBottom: 40, gap: 16 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
        <Pressable onPress={rename} accessibilityRole="button" accessibilityLabel="Rename workout">
          <Text style={{ color: C.text, fontSize: 30, fontWeight: '700' }}>{w.name}</Text>
          <Text style={{ color: C.sub, fontSize: 14 }}>{dayLabel(w.startedAt)}</Text>
        </Pressable>

        {w.exercises.map((we, ei) => (
          <ExerciseCard
            key={`${we.exerciseId}-${ei}`}
            exercise={exerciseOf(we.exerciseId)}
            sets={we.sets}
            previous={previousFor(data.workouts, we.exerciseId)}
            rest={data.rest?.exerciseIndex === ei ? data.rest : null}
            now={now}
            restSec={restFor(exerciseOf(we.exerciseId))}
            onSet={(si, patch) => editSet(ei, si, patch)}
            onTick={(si) => tick(ei, si)}
            onAddSet={() => addSet(ei)}
            onRemoveSet={(si) => removeSet(ei, si)}
            onMenu={() => exerciseMenu(ei)}
            onRest={() => {
              const ex = exerciseOf(we.exerciseId);
              if (ex) restMenu(ex);
            }}
            onSkipRest={stopRest}
            onNudgeRest={nudgeRest}
          />
        ))}

        {!w.exercises.length ? (
          <Text style={{ color: C.sub, fontSize: 15, textAlign: 'center', marginVertical: 12 }}>Add your first exercise to start logging.</Text>
        ) : null}

        <Button label="Add exercises" kind="secondary" onPress={() => setPicking(true)} />
        <Button label="Cancel workout" kind="danger" onPress={confirmCancel} />
      </ScrollView>

      {isMusicAvailable ? (
        <View style={{ paddingHorizontal: 12, paddingTop: 6 }}>
          <MiniPlayer state={music.state} playlist={playlist} onControl={music.control} onStart={() => music.play(playlist)} onOpen={() => nav.open({ name: 'music' })} />
        </View>
      ) : null}

      <ExercisePicker visible={picking} exclude={w.exercises.map((e) => e.exerciseId)} onClose={() => setPicking(false)} onPick={addExercises} />
    </SafeAreaView>
  );
}

function ExerciseCard({
  exercise,
  sets,
  previous,
  rest,
  now,
  restSec,
  onSet,
  onTick,
  onAddSet,
  onRemoveSet,
  onMenu,
  onRest,
  onSkipRest,
  onNudgeRest,
}: {
  exercise?: Exercise;
  sets: SetEntry[];
  previous: SetEntry[];
  rest: Rest | null;
  now: number;
  restSec: number;
  onSet: (si: number, patch: Partial<SetEntry>) => void;
  onTick: (si: number) => void;
  onAddSet: () => void;
  onRemoveSet: (si: number) => void;
  onMenu: () => void;
  onRest: () => void;
  onSkipRest: () => void;
  onNudgeRest: (sec: number) => void;
}) {
  return (
    <View style={st.card}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <GroupBadge group={exercise?.group ?? 'other'} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: C.text, fontSize: 17, fontWeight: '700' }} numberOfLines={1}>
            {exercise?.name ?? 'Deleted exercise'}
          </Text>
          {exercise?.cue ? <Text style={{ color: C.sub, fontSize: 13 }}>{exercise.cue}</Text> : null}
        </View>
        <Pressable onPress={onRest} hitSlop={6} accessibilityRole="button" accessibilityLabel="Rest time" style={st.restChip}>
          <Ionicons name="timer-outline" size={14} color={C.sub} />
          <Text style={{ color: C.sub, fontSize: 13, fontWeight: '600' }}>{restSec > 0 ? clock(restSec) : 'Off'}</Text>
        </Pressable>
        <Pressable onPress={onMenu} hitSlop={8} accessibilityRole="button" accessibilityLabel="Exercise options">
          <Ionicons name="ellipsis-horizontal" size={20} color={C.sub} />
        </Pressable>
      </View>

      <View style={[st.row, { marginTop: 6 }]}>
        <Text style={[st.head, { width: 34 }]}>SET</Text>
        <Text style={[st.head, { flex: 1 }]}>PREVIOUS</Text>
        <Text style={[st.head, { width: 74, textAlign: 'center' }]}>LBS</Text>
        <Text style={[st.head, { width: 60, textAlign: 'center' }]}>REPS</Text>
        <View style={{ width: 40, alignItems: 'center' }}>
          <Ionicons name="checkmark" size={16} color={C.sub} />
        </View>
      </View>

      {sets.map((s, si) => {
        const p = previous[si];
        const resting = rest && rest.setIndex === si && rest.endsAt > now;
        return (
          <View key={si}>
            <View style={[st.row, st.setRow, s.done && { backgroundColor: C.greenDeep }]}>
              <Pressable onPress={() => onRemoveSet(si)} hitSlop={4} style={{ width: 34 }} accessibilityLabel={`Set ${si + 1}, tap to delete`}>
                <Text style={{ color: C.text, fontSize: 15, fontWeight: '700' }}>{si + 1}</Text>
              </Pressable>
              <Text style={{ flex: 1, color: '#6B7482', fontSize: 14 }} numberOfLines={1}>
                {p ? `${fmt(p.weight)} × ${p.reps}` : '—'}
              </Text>
              <NumInput value={s.weight} decimal width={74} done={s.done} onChange={(v) => onSet(si, { weight: v })} label={`Set ${si + 1} pounds`} />
              <NumInput value={s.reps} width={60} done={s.done} onChange={(v) => onSet(si, { reps: v })} label={`Set ${si + 1} reps`} />
              <Pressable
                onPress={() => onTick(si)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: s.done }}
                accessibilityLabel={`Set ${si + 1} done`}
                hitSlop={4}
                style={{ width: 40, alignItems: 'center' }}
              >
                <View style={[st.check, s.done && { backgroundColor: C.green, borderColor: C.green }]}>
                  <Ionicons name="checkmark" size={18} color={s.done ? C.bg : '#4A5260'} />
                </View>
              </Pressable>
            </View>
            {resting ? <RestBar rest={rest!} now={now} onSkip={onSkipRest} onNudge={onNudgeRest} /> : null}
          </View>
        );
      })}

      <Pressable onPress={onAddSet} style={st.addSet} accessibilityRole="button">
        <Ionicons name="add" size={18} color={C.text} />
        <Text style={{ color: C.text, fontSize: 15, fontWeight: '600' }}>Add set</Text>
      </Pressable>
    </View>
  );
}

/** Countdown under the set you just ticked: −15 s, the bar and time left, +15 s, Skip. */
function RestBar({ rest, now, onSkip, onNudge }: { rest: Rest; now: number; onSkip: () => void; onNudge: (sec: number) => void }) {
  const left = Math.max(0, (rest.endsAt - now) / 1000);
  const pct = Math.max(0, Math.min(1, left / rest.totalSec));
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8 }}>
      <Pressable onPress={() => onNudge(-15)} hitSlop={6} style={st.nudge} accessibilityLabel="15 seconds less">
        <Text style={st.nudgeText}>−15</Text>
      </Pressable>
      <View style={st.restTrack}>
        <View style={[st.restFill, { width: `${pct * 100}%` }]} />
        <Text style={st.restText}>Rest {clock(Math.ceil(left))}</Text>
      </View>
      <Pressable onPress={() => onNudge(15)} hitSlop={6} style={st.nudge} accessibilityLabel="15 seconds more">
        <Text style={st.nudgeText}>+15</Text>
      </Pressable>
      <Pressable onPress={onSkip} hitSlop={6} accessibilityRole="button">
        <Text style={{ color: C.blue, fontSize: 14, fontWeight: '700' }}>Skip</Text>
      </Pressable>
    </View>
  );
}

/** A number box that lets you type "12." on the way to "12.5". Tapping selects it, so you can just type over. */
function NumInput({ value, onChange, decimal = false, width, done, label }: { value: number; onChange: (v: number) => void; decimal?: boolean; width: number; done: boolean; label: string }) {
  const shown = value ? String(value) : '';
  const [text, setText] = useState(shown);
  useEffect(() => {
    if ((parseFloat(text) || 0) !== value) setText(shown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  const style = useMemo(() => [st.input, { width: width - 8 }, done && { backgroundColor: 'transparent' }], [width, done]);
  return (
    <View style={{ width, alignItems: 'center' }}>
      <TextInput
        accessibilityLabel={label}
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
        style={style}
        maxLength={decimal ? 6 : 3}
      />
    </View>
  );
}

const st = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 8 },
  clock: { color: C.text, fontSize: 17, fontWeight: '700', fontVariant: ['tabular-nums'] },
  card: { backgroundColor: C.card, borderRadius: 18, padding: 14, gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center' },
  setRow: { minHeight: 44, borderRadius: 10, paddingHorizontal: 4, marginHorizontal: -4 },
  head: { color: C.sub, fontSize: 12, fontWeight: '700', letterSpacing: 0.6 },
  input: {
    backgroundColor: C.line,
    color: C.text,
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
    borderRadius: 10,
    paddingVertical: 7,
  },
  check: { width: 30, height: 30, borderRadius: 9, borderWidth: 1.5, borderColor: '#3A424E', alignItems: 'center', justifyContent: 'center' },
  addSet: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 40, borderRadius: 12, backgroundColor: C.line, marginTop: 8 },
  restChip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, height: 28, borderRadius: 999, backgroundColor: C.line },
  restTrack: { flex: 1, height: 30, borderRadius: 10, backgroundColor: C.blueDeep, overflow: 'hidden', justifyContent: 'center' },
  restFill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: C.blueChip },
  restText: { color: C.blueSoft, fontSize: 14, fontWeight: '700', textAlign: 'center', fontVariant: ['tabular-nums'] },
  nudge: { paddingHorizontal: 8, height: 30, borderRadius: 10, backgroundColor: C.line, justifyContent: 'center' },
  nudgeText: { color: C.text, fontSize: 13, fontWeight: '700' },
});
