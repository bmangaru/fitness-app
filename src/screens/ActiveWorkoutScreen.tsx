import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActionSheetIOS, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Nav } from '../../App';
import { endLiveRest, readLiveRest } from '../../modules/lift-rest';
import { isMusicAvailable } from '../../modules/suite-music';
import ExercisePicker from '../components/ExercisePicker';
import { MiniPlayer } from '../components/NowPlaying';
import Animated, { LayoutAnimationConfig } from 'react-native-reanimated';
import CardioRounds from '../components/CardioRounds';
import { keypadIn, keypadOut, listEnter, listExit, listLayout } from '../motion';
import Keypad, { Host, KeyField, useKeyTyping } from '../components/Keypad';
import { FIELDS, FieldKey, Key, typedText } from '../keypad';
import RestChip from '../components/RestChip';
import SwipeRow from '../components/SwipeRow';
import { Button, IconButton, Pill } from '../components/ui';
import * as haptic from '../haptics';
import { useNow } from '../hooks';
import { bestFor, cardioText, checkSet, clock, counts, dayLabel, fmt, nextSet, nextUp, previousFor, startingSets, stepRest, unfinishedSets } from '../logic';
import { defaultTrack, isCardio, levelLabel } from '../library';
import { useMusic } from '../music';
import { bestsFor, setIsPR } from '../progress';
import { beginRest, endRest, moveRest } from '../rest';
import { useData } from '../store';
import MuscleBadge from '../components/MuscleIcon';
import { C } from '../theme';
import type { Data, Exercise, Rest, SetEntry, Workout } from '../types';


export default function ActiveWorkoutScreen({ nav }: { nav: Nav }) {
  const { data, update } = useData();
  const w = data.active;
  const now = useNow(250, !!w);
  const [picking, setPicking] = useState(false);
  const [openChip, setOpenChip] = useState<number | null>(null);
  const [scrollOn, setScrollOn] = useState(true);
  const music = useMusic(isMusicAvailable);
  const playlist = data.settings.playlistName;

  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const cardY = useRef<number[]>([]);
  const [focus, setFocus] = useState<{ ei: number; si: number; f: FieldKey } | null>(null);
  const keys = useKeyTyping();
  const typing = keys.typing;
  const fieldRefs = useRef(new Map<string, Host>());
  const contentRef = useRef<Host>(null);
  const lastLocal = useRef(0); // when this screen last changed the rest itself
  const lastSync = useRef(0);

  const rest = data.rest;

  // Rest over while the app is open: a buzz and the chip goes back to gray. Also picks up
  // −30 / +30 / Skip pressed on the Lock Screen while the app was in the background.
  useEffect(() => {
    if (!rest) return;
    if (now >= rest.endsAt) {
      haptic.success();
      endLiveRest(); // the "Rest over" alert is left alone, it's going off now
      update((d) => ({ ...d, rest: null }));
      return;
    }
    if (now - lastSync.current < 1000 || now - lastLocal.current < 2500) return;
    lastSync.current = now;
    const saved = readLiveRest();
    if (!saved) return;
    if (!saved.endsAt) update((d) => ({ ...d, rest: null }));
    else if (Math.abs(saved.endsAt - rest.endsAt) > 500) update((d) => (d.rest ? { ...d, rest: { ...d.rest, endsAt: saved.endsAt, totalSec: saved.totalSec || d.rest.totalSec } } : d));
  }, [now, rest, update]);

  const closeChip = useCallback((o: boolean) => !o && setOpenChip(null), []);

  // Your bests per exercise, worked out once per change to History (not on every clock tick).
  const exerciseIds = (w?.exercises ?? []).map((e) => e.exerciseId).join(',');
  const bests = useMemo(() => {
    const m = new Map<string, ReturnType<typeof bestsFor>>();
    for (const id of exerciseIds.split(',').filter(Boolean)) m.set(id, bestsFor(data.workouts, id));
    return m;
  }, [data.workouts, exerciseIds]);

  if (!w) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: C.bg, padding: 20, gap: 16 }}>
        <Text style={{ color: C.text, fontSize: 20, fontWeight: '700' }}>No workout in progress</Text>
        <Button label="Back" kind="secondary" onPress={() => nav.home()} />
      </SafeAreaView>
    );
  }

  /** Changes the workout in progress. */
  const edit = (fn: (w: Workout, d: Data) => Workout, restFn?: (r: Rest | null) => Rest | null) =>
    update((d) => (d.active ? { ...d, active: fn(d.active, d), rest: restFn ? restFn(d.rest) : d.rest } : d));

  const editSet = (ei: number, si: number, patch: Partial<SetEntry>) =>
    edit((w) => ({
      ...w,
      exercises: w.exercises.map((ex, i) => (i !== ei ? ex : { ...ex, sets: ex.sets.map((s, j) => (j === si ? { ...s, ...patch } : s)) })),
    }));

  const exerciseOf = (id: string) => data.exercises.find((e) => e.id === id);
  const nameOf = (id: string) => exerciseOf(id)?.name ?? 'Exercise';
  const restFor = (e?: Exercise) => e?.restSec ?? data.settings.restSec;

  // ---------------- Rest ----------------

  const startRest = (ei: number, si: number, after: Workout) => {
    const sec = restFor(exerciseOf(after.exercises[ei].exerciseId));
    if (sec <= 0) {
      if (rest) stopRest();
      return;
    }
    const r: Rest = { exerciseIndex: ei, setIndex: si, endsAt: Date.now() + sec * 1000, totalSec: sec };
    lastLocal.current = Date.now();
    update((d) => ({ ...d, rest: r }));
    beginRest(r.endsAt, sec, nextUp(after, ei, si, nameOf, (id) => previousFor(data.workouts, id)));
  };

  function stopRest() {
    lastLocal.current = Date.now();
    update((d) => ({ ...d, rest: null }));
    endRest();
  }

  const adjustRest = (dir: 1 | -1) => {
    if (!rest) return;
    const endsAt = rest.endsAt + dir * 30_000;
    if (endsAt <= Date.now() + 1000) return stopRest();
    const totalSec = Math.max(rest.totalSec, Math.ceil((endsAt - Date.now()) / 1000));
    lastLocal.current = Date.now();
    update((d) => (d.rest ? { ...d, rest: { ...d.rest, endsAt, totalSec } } : d));
    moveRest(endsAt, totalSec);
  };

  // ---------------- Sets ----------------

  /** Returns true when the set was marked done straight away (no question asked). */
  const tick = (ei: number, si: number): boolean => {
    const set = w.exercises[ei].sets[si];
    if (set.done) {
      haptic.tap();
      editSet(ei, si, { done: false, doneAt: undefined });
      if (rest?.exerciseIndex === ei && rest.setIndex === si) stopRest();
      return false;
    }
    if (set.reps <= 0) {
      haptic.warn();
      Alert.alert('Add your reps first', 'Type how many reps you did, then tap ✓.');
      return false;
    }
    const markDone = (s: SetEntry) => {
      // A new personal record gets a bigger buzz than an ordinary tick.
      if (setIsPR({ ...s, done: true }, bests.get(w.exercises[ei].exerciseId) ?? bestsFor(data.workouts, w.exercises[ei].exerciseId))) haptic.success();
      else haptic.tick();
      const after: Workout = {
        ...w,
        exercises: w.exercises.map((ex, i) => (i !== ei ? ex : { ...ex, sets: ex.sets.map((x, j) => (j === si ? { ...x, ...s, done: true } : x)) })),
      };
      editSet(ei, si, { ...s, done: true, doneAt: Date.now() });
      startRest(ei, si, after);
    };
    const { heaviest } = bestFor(data.workouts, w.exercises[ei].exerciseId);
    const warn = checkSet(set, heaviest);
    if (!warn) {
      markDone(set);
      return true;
    }
    haptic.warn();
    const buttons: any[] = [{ text: 'Cancel', style: 'cancel' }];
    if (warn.swapped) buttons.push({ text: `${fmt(warn.swapped.weight)} lb × ${fmt(warn.swapped.reps)}`, onPress: () => markDone(warn.swapped!) });
    buttons.push({ text: warn.swapped ? `${fmt(set.weight)} lb × ${set.reps}` : 'Yes, keep it', onPress: () => markDone(set) });
    Alert.alert('Check this set', warn.message, buttons);
    return false;
  };

  /** Cardio rounds: no typo check and no rest timer. */
  const tickCardio = (ei: number, si: number): boolean => {
    const set = w.exercises[ei].sets[si];
    if (set.done) {
      haptic.tap();
      editSet(ei, si, { done: false, doneAt: undefined });
      return false;
    }
    if (!(set.seconds ?? 0)) {
      haptic.warn();
      Alert.alert('Add your time first', 'Type how long you went, for example 20 for 20 minutes, then tap Done.');
      return false;
    }
    const best = bests.get(w.exercises[ei].exerciseId) ?? bestsFor(data.workouts, w.exercises[ei].exerciseId);
    if (setIsPR({ ...set, done: true }, best)) haptic.success();
    else haptic.tick();
    editSet(ei, si, { done: true, doneAt: Date.now() });
    return true;
  };

  const addSet = (ei: number) => {
    haptic.tap();
    edit((w, d) => ({
      ...w,
      exercises: w.exercises.map((ex, i) => (i !== ei ? ex : { ...ex, sets: [...ex.sets, nextSet(ex.sets, previousFor(d.workouts, ex.exerciseId))] })),
    }));
  };

  /** Swiped away: no question asked, the swipe was the decision. */
  const deleteSet = (ei: number, si: number) => {
    haptic.thud();
    setFocus(null);
    edit(
      (w) => ({ ...w, exercises: w.exercises.map((ex, i) => (i !== ei ? ex : { ...ex, sets: ex.sets.filter((_, j) => j !== si) })) }),
      (r) => (r && r.exerciseIndex === ei && r.setIndex > si ? { ...r, setIndex: r.setIndex - 1 } : r),
    );
  };

  // ---------------- Exercises ----------------

  const addExercises = (ids: string[]) => {
    setPicking(false);
    if (!ids.length) return;
    haptic.tap();
    edit((w, d) => ({ ...w, exercises: [...w.exercises, ...ids.map((id) => ({ exerciseId: id, sets: startingSets(previousFor(d.workouts, id), isCardio(d.exercises.find((e) => e.id === id))) }))] }));
  };

  const moveExercise = (ei: number, by: number) => {
    const j = ei + by;
    if (j < 0 || j >= w.exercises.length) return;
    haptic.tap();
    edit(
      (w) => {
        const list = [...w.exercises];
        [list[ei], list[j]] = [list[j], list[ei]];
        return { ...w, exercises: list };
      },
      (r) => (!r ? r : r.exerciseIndex === ei ? { ...r, exerciseIndex: j } : r.exerciseIndex === j ? { ...r, exerciseIndex: ei } : r),
    );
  };

  const removeExercise = (ei: number) =>
    Alert.alert(`Remove ${nameOf(w.exercises[ei].exerciseId)}?`, 'Its sets in this workout will be removed.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          haptic.thud();
          if (rest?.exerciseIndex === ei) endRest();
          edit(
            (w) => ({ ...w, exercises: w.exercises.filter((_, i) => i !== ei) }),
            (r) => (!r || r.exerciseIndex === ei ? null : r.exerciseIndex > ei ? { ...r, exerciseIndex: r.exerciseIndex - 1 } : r),
          );
        },
      },
    ]);

  const editExercise = (id: string, patch: Partial<Exercise>) =>
    update((d) => ({ ...d, exercises: d.exercises.map((e) => (e.id === id ? { ...e, ...patch } : e)) }));

  const exerciseMenu = (ei: number) => {
    const ex = exerciseOf(w.exercises[ei].exerciseId);
    if (!ex) return;
    haptic.tap();
    const options = ['Edit cue', 'Move up', 'Move down', 'Remove from workout', 'Cancel'];
    ActionSheetIOS.showActionSheetWithOptions(
      { title: ex.name, options, destructiveButtonIndex: 3, cancelButtonIndex: 4, userInterfaceStyle: 'dark' },
      (i) => {
        if (i === 0) Alert.prompt('Cue', `Shown under ${ex.name} every time.`, (t) => editExercise(ex.id, { cue: t.trim() }), 'plain-text', ex.cue);
        if (i === 1) moveExercise(ei, -1);
        if (i === 2) moveExercise(ei, 1);
        if (i === 3) removeExercise(ei);
      },
    );
  };

  const rename = () => Alert.prompt('Workout name', undefined, (t) => t.trim() && edit((w) => ({ ...w, name: t.trim() })), 'plain-text', w.name);

  // ---------------- Finish / cancel ----------------

  const finish = () => {
    setFocus(null);
    const doneCount = w.exercises.reduce((n, ex) => n + ex.sets.filter(counts).length, 0);
    const open = unfinishedSets(w);
    if (!doneCount && !open) {
      haptic.warn();
      Alert.alert('Nothing logged yet', 'Tick at least one set to save this workout.', [
        { text: 'Keep going', style: 'cancel' },
        { text: 'Cancel workout', style: 'destructive', onPress: cancelWorkout },
      ]);
      return;
    }
    haptic.tap();
    if (!open) return nav.open({ name: 'finish', unfinished: 'discard' });
    const buttons: any[] = [{ text: 'Tick them and finish', onPress: () => nav.open({ name: 'finish', unfinished: 'complete' }) }];
    // Dropping them only makes sense when something else was ticked.
    if (doneCount) buttons.push({ text: 'Drop them and finish', style: 'destructive', onPress: () => nav.open({ name: 'finish', unfinished: 'discard' }) });
    buttons.push({ text: 'Keep going', style: 'cancel' });
    Alert.alert('Finish workout?', `${open} set${open > 1 ? 's are' : ' is'} filled in but not ticked.`, buttons);
  };

  function cancelWorkout() {
    haptic.thud();
    endRest();
    update((d) => ({ ...d, active: null, rest: null }));
    nav.home();
  }

  const confirmCancel = () =>
    Alert.alert('Cancel this workout?', 'Nothing from it will be saved.', [
      { text: 'Keep going', style: 'cancel' },
      { text: 'Cancel workout', style: 'destructive', onPress: cancelWorkout },
    ]);

  // ---------------- Keypad ----------------
  // Lift's own number pad. Next walks LBS → REPS → REST; Start rest ticks the set and starts the timer.

  const setOf = (ei: number, si: number) => w.exercises[ei]?.sets[si];
  const here = focus && setOf(focus.ei, focus.si) ? focus : null;

  const flowFor = (ei: number, si: number): FieldKey[] => {
    const ex = exerciseOf(w.exercises[ei].exerciseId);
    if (isCardio(ex)) {
      const t = ex?.track ?? defaultTrack(ex?.equipment ?? 'treadmill');
      return ['sec', ...(t.distance ? (['mi'] as const) : []), ...(t.level ? (['level'] as const) : []), ...(t.calories ? (['cal'] as const) : [])];
    }
    return setOf(ei, si)?.done || restFor(ex) <= 0 ? ['w', 'r'] : ['w', 'r', 'rest'];
  };

  const valueAt = (ei: number, si: number, f: FieldKey): number => {
    const s = setOf(ei, si);
    if (!s) return 0;
    switch (f) {
      case 'w': return s.weight;
      case 'r': return s.reps;
      case 'rest': return restFor(exerciseOf(w.exercises[ei].exerciseId));
      case 'sec': return s.seconds ?? 0;
      case 'mi': return s.miles ?? 0;
      case 'level': return s.level ?? 0;
      case 'cal': return s.calories ?? 0;
    }
  };

  const saveAt = (ei: number, si: number, f: FieldKey, v: number) => {
    if (f === 'rest') {
      const ex = exerciseOf(w.exercises[ei].exerciseId);
      return ex && editExercise(ex.id, { restSec: v });
    }
    const key = ({ w: 'weight', r: 'reps', sec: 'seconds', mi: 'miles', level: 'level', cal: 'calories' } as const)[f];
    editSet(ei, si, { [key]: v } as Partial<SetEntry>);
  };

  const show = (f: FieldKey, v: number) => (f === 'rest' || f === 'sec' ? clock(v) : f === 'cal' || f === 'r' ? String(Math.round(v)) : fmt(v));

  const openField = (ei: number, si: number, f: FieldKey) => {
    setOpenChip(null);
    const moved = !here || here.ei !== ei || here.si !== si;
    setFocus({ ei, si, f });
    keys.start(valueAt(ei, si, f));
    if (moved) bringIntoView(`${ei}:${si}:${f === 'rest' ? 'r' : f}`);
  };

  /** Keep the box you're typing in above the keypad (after the keypad has slid in). */
  const bringIntoView = (key: string) =>
    setTimeout(() => {
      const target = fieldRefs.current.get(key);
      const content = contentRef.current;
      if (!target || !content) return;
      target.measureLayout(
        content,
        (_x, y) => scroll.current?.scrollTo({ y: Math.max(0, y - 150), animated: true }),
        () => {},
      );
    }, 80);

  const onKey = (k: Key) => {
    if (!here) return;
    const { ei, si, f } = here;
    keys.key(k, FIELDS[f], (v) => saveAt(ei, si, f, v));
  };

  /** The next set still to do: in this exercise first, then the ones after it. */
  const nextOpenSet = (ei: number, si: number, sameExercise: boolean) => {
    for (let e = ei; e < w.exercises.length; e++) {
      if (sameExercise && e !== ei) break;
      const sets = w.exercises[e].sets;
      for (let j = e === ei ? si + 1 : 0; j < sets.length; j++) if (!sets[j].done) return { ei: e, si: j };
    }
    return null;
  };

  const onAction = () => {
    if (!here) return;
    const flow = flowFor(here.ei, here.si);
    const at = flow.indexOf(here.f);
    if (at >= 0 && at < flow.length - 1) return openField(here.ei, here.si, flow[at + 1]);
    const set = setOf(here.ei, here.si);
    if (set && !set.done) {
      const cardio = isCardio(exerciseOf(w.exercises[here.ei].exerciseId));
      const ok = cardio ? tickCardio(here.ei, here.si) : tick(here.ei, here.si);
      if (!ok) {
        // Missing reps: go back to them. A typo question: get out of the way.
        if (!cardio && set.reps <= 0) openField(here.ei, here.si, 'r');
        else setFocus(null);
        return;
      }
      const next = nextOpenSet(here.ei, here.si, true);
      if (next) openField(next.ei, next.si, flowFor(next.ei, next.si)[0]);
      else setFocus(null);
      return;
    }
    const next = nextOpenSet(here.ei, here.si, false);
    if (next) openField(next.ei, next.si, flowFor(next.ei, next.si)[0]);
    else setFocus(null);
  };

  const fieldText = (ei: number, si: number, f: FieldKey) => {
    const v = valueAt(ei, si, f);
    if (here && here.ei === ei && here.si === si && here.f === f) return typedText(typing, v, FIELDS[f], (n) => show(f, n));
    return v ? show(f, v) : '';
  };
  const isOld = (ei: number, si: number, f: FieldKey) => !!here && here.ei === ei && here.si === si && here.f === f && typing.fresh && !!valueAt(ei, si, f);
  const refFor = (key: string) => (v: Host | null) => {
    if (v) fieldRefs.current.set(key, v);
    else fieldRefs.current.delete(key);
  };

  const keypad = (() => {
    if (!here) return null;
    const ex = exerciseOf(w.exercises[here.ei].exerciseId);
    const cardio = isCardio(ex);
    const flow = flowFor(here.ei, here.si);
    const set = setOf(here.ei, here.si)!;
    const last = flow.indexOf(here.f) === flow.length - 1;
    const prev = previousFor(data.workouts, w.exercises[here.ei].exerciseId);
    const p = prev[here.si] ?? prev[prev.length - 1];
    const lvl = levelLabel(ex?.equipment);
    const label = (f: FieldKey) => (f === 'level' ? lvl.toUpperCase() : FIELDS[f].label);
    let hint = p ? `Last time ${cardio ? cardioText(p, lvl.toLowerCase()) : `${fmt(p.weight)} × ${p.reps}`}` : 'First time';
    if (here.f === 'rest') hint = `${ex?.name ?? 'Exercise'} rest · 230 = 2:30`;
    else if (here.f === 'sec') hint = '2030 = 20:30';
    const action = !last || set.done ? { label: 'Next', kind: 'next' as const } : here.f === 'rest' ? { label: 'Start rest', kind: 'go' as const } : { label: 'Done', kind: 'go' as const };
    return (
      <Keypad
        spec={FIELDS[here.f]}
        title={`${cardio ? 'ROUND' : 'SET'} ${here.si + 1} · `}
        flow={flow.map((f) => ({ label: label(f), on: f === here.f }))}
        hint={hint}
        big={here.f === 'rest' ? fieldText(here.ei, here.si, 'rest') || '0:00' : undefined}
        action={action}
        onKey={onKey}
        onAction={onAction}
        onHide={() => setFocus(null)}
      />
    );
  })();

  const restLeft = rest ? Math.max(0, Math.ceil((rest.endsAt - now) / 1000)) : 0;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top', 'bottom']}>
      <View style={st.top}>
        <IconButton name="chevron-down" label="Minimize" onPress={() => nav.back()} />
        <View style={{ alignItems: 'center', gap: 4 }}>
          <Text style={st.clock}>{clock((now - w.startedAt) / 1000)}</Text>
          {rest && restLeft > 0 ? (
            <Pressable
              onPress={() => scroll.current?.scrollTo({ y: Math.max(0, (cardY.current[rest.exerciseIndex] ?? 0) - 12), animated: true })}
              accessibilityRole="button"
              accessibilityLabel={`Resting, ${clock(restLeft)} left. Show exercise`}
              style={st.restPill}
            >
              <Ionicons name="timer-outline" size={12} color={C.blueSoft} />
              <Text style={st.restPillText}>Rest {clock(restLeft)}</Text>
            </Pressable>
          ) : null}
        </View>
        <Pill label="Finish" onPress={finish} />
      </View>

      <ScrollView
        ref={scroll}
        scrollEnabled={scrollOn}
        onScrollBeginDrag={() => setOpenChip(null)}
        contentContainerStyle={{ padding: 20, paddingTop: 4, paddingBottom: 40, gap: 16 }}
        keyboardShouldPersistTaps="handled"
      >
        <View ref={contentRef} style={{ gap: 16 }}>
        <Pressable onPress={rename} accessibilityRole="button" accessibilityLabel="Rename workout">
          <Text style={{ color: C.text, fontSize: 30, fontWeight: '700' }}>{w.name}</Text>
          <Text style={{ color: C.sub, fontSize: 14 }}>{dayLabel(w.startedAt)}</Text>
        </Pressable>

        {/* Cards already on screen when the page opens don't fade in; new ones do. */}
        <LayoutAnimationConfig skipEntering>
        {w.exercises.map((we, ei) => {
          const ex = exerciseOf(we.exerciseId);
          const previous = previousFor(data.workouts, we.exerciseId);
          const best = bests.get(we.exerciseId) ?? bestsFor(data.workouts, we.exerciseId);
          // Keyed by exercise (and which copy of it), so moving or removing a card animates it.
          const copy = w.exercises.slice(0, ei).filter((x) => x.exerciseId === we.exerciseId).length;
          return (
            <Animated.View
              key={`${we.exerciseId}-${copy}`}
              entering={listEnter}
              exiting={listExit}
              layout={listLayout}
              style={st.card}
              onLayout={(e) => (cardY.current[ei] = e.nativeEvent.layout.y)}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <MuscleBadge muscle={ex?.muscle ?? 'other'} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: C.text, fontSize: 17, fontWeight: '700' }} numberOfLines={1}>
                    {ex?.name ?? 'Deleted exercise'}
                  </Text>
                  {ex?.cue ? <Text style={{ color: C.sub, fontSize: 13 }}>{ex.cue}</Text> : null}
                </View>
                {isCardio(ex) ? null : <RestChip
                  restSec={restFor(ex)}
                  rest={rest?.exerciseIndex === ei ? rest : null}
                  now={now}
                  open={openChip === ei}
                  onOpen={(o) => (o ? setOpenChip(ei) : closeChip(false))}
                  onStep={(dir) => ex && editExercise(ex.id, { restSec: stepRest(restFor(ex), dir) })}
                  onAdjust={adjustRest}
                  onSkip={stopRest}
                />}
                <Pressable onPress={() => exerciseMenu(ei)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Exercise options">
                  <Ionicons name="ellipsis-horizontal" size={20} color={C.sub} />
                </Pressable>
              </View>

              {isCardio(ex) ? (
                <CardioRounds
                  exercise={ex}
                  sets={we.sets}
                  previous={previous}
                  best={best}
                  live
                  keypad={{
                    isOn: (si, f) => !!here && here.ei === ei && here.si === si && here.f === f,
                    text: (si, f) => fieldText(ei, si, f),
                    old: (si, f) => isOld(ei, si, f),
                    open: (si, f) => openField(ei, si, f),
                    ref: (si, f) => refFor(`${ei}:${si}:${f}`),
                  }}
                  onSet={(si, patch) => editSet(ei, si, patch)}
                  onDone={(si) => tickCardio(ei, si)}
                  onAdd={() => addSet(ei)}
                  onDelete={(si) => deleteSet(ei, si)}
                  onSwipe={(a) => setScrollOn(!a)}
                />
              ) : (
              <>
              <View style={[st.row, { marginTop: 6 }]}>
                <Text style={[st.head, { width: 34 }]}>SET</Text>
                <Text style={[st.head, { flex: 1 }]}>PREVIOUS</Text>
                <Text style={[st.head, { width: 74, textAlign: 'center' }]}>LBS</Text>
                <Text style={[st.head, { width: 60, textAlign: 'center' }]}>REPS</Text>
                <View style={{ width: 40, alignItems: 'center' }}>
                  <Ionicons name="checkmark" size={16} color={C.sub} />
                </View>
              </View>

              {we.sets.map((s, si) => {
                const p = previous[si];
                return (
                  <Animated.View key={si} entering={listEnter} layout={listLayout}>
                  <SwipeRow onDelete={() => deleteSet(ei, si)} onSwipe={(a) => setScrollOn(!a)}>
                    <View style={[st.row, st.setRow, s.done && { backgroundColor: C.greenDeep }]}>
                      <View style={{ width: 34 }}>
                        <Text style={{ color: C.text, fontSize: 15, fontWeight: '700' }}>{si + 1}</Text>
                        {setIsPR(s, best) ? <Text style={st.pr} accessibilityLabel="Personal record">PR</Text> : null}
                      </View>
                      <Text style={{ flex: 1, color: '#6B7482', fontSize: 14 }} numberOfLines={1}>
                        {p ? `${fmt(p.weight)} × ${p.reps}` : '—'}
                      </Text>
                      <View style={{ width: 74, alignItems: 'center' }}>
                        <KeyField
                          width={66}
                          text={fieldText(ei, si, 'w')}
                          placeholder="0"
                          active={!!here && here.ei === ei && here.si === si && here.f === 'w'}
                          dim={isOld(ei, si, 'w') ? 'old' : s.done ? 'done' : undefined}
                          onPress={() => openField(ei, si, 'w')}
                          label={`Set ${si + 1} pounds`}
                          fieldRef={refFor(`${ei}:${si}:w`)}
                        />
                      </View>
                      <View style={{ width: 60, alignItems: 'center' }}>
                        <KeyField
                          width={52}
                          text={fieldText(ei, si, 'r')}
                          placeholder="0"
                          active={!!here && here.ei === ei && here.si === si && here.f === 'r'}
                          dim={isOld(ei, si, 'r') ? 'old' : s.done ? 'done' : undefined}
                          onPress={() => openField(ei, si, 'r')}
                          label={`Set ${si + 1} reps`}
                          fieldRef={refFor(`${ei}:${si}:r`)}
                        />
                      </View>
                      <Pressable
                        onPress={() => {
                          if (here?.ei === ei && here.si === si) setFocus(null);
                          tick(ei, si);
                        }}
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
                  </SwipeRow>
                  </Animated.View>
                );
              })}

              <Animated.View layout={listLayout}>
              <Pressable onPress={() => addSet(ei)} style={st.addSet} accessibilityRole="button">
                <Ionicons name="add" size={18} color={C.text} />
                <Text style={{ color: C.text, fontSize: 15, fontWeight: '600' }}>Add set</Text>
              </Pressable>
              </Animated.View>
              </>
              )}
            </Animated.View>
          );
        })}
        </LayoutAnimationConfig>

        {!w.exercises.length ? (
          <Text style={{ color: C.sub, fontSize: 15, textAlign: 'center', marginVertical: 12 }}>Add your first exercise to start logging.</Text>
        ) : (
          <Text style={{ color: '#6B7482', fontSize: 13, textAlign: 'center' }}>Swipe a set left to delete it.</Text>
        )}

        <Button
          label="Add exercises"
          kind="secondary"
          onPress={() => {
            haptic.tap();
            setFocus(null);
            setPicking(true);
          }}
        />
        <Button label="Cancel workout" kind="danger" onPress={confirmCancel} />
        </View>
      </ScrollView>

      {/* The keypad slides up over the player's spot, and the player fades back when it's hidden. */}
      {keypad ? (
        <Animated.View key="keypad" entering={keypadIn} exiting={keypadOut}>
          {keypad}
        </Animated.View>
      ) : isMusicAvailable ? (
        <Animated.View key="player" entering={listEnter} style={{ paddingHorizontal: 12, paddingTop: 6 }}>
          <MiniPlayer state={music.state} playlist={playlist} onControl={music.control} onStart={() => music.play(playlist)} onOpen={() => nav.open({ name: 'music' })} />
        </Animated.View>
      ) : null}

      <ExercisePicker visible={picking} exclude={w.exercises.map((e) => e.exerciseId)} onClose={() => setPicking(false)} onPick={addExercises} />
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 8, minHeight: 64 },
  clock: { color: C.text, fontSize: 17, fontWeight: '700', fontVariant: ['tabular-nums'] },
  restPill: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: C.blueDeep, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  restPillText: { color: C.blueSoft, fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
  card: { backgroundColor: C.card, borderRadius: 18, padding: 14, gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center' },
  setRow: { minHeight: 44, paddingHorizontal: 4 },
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
  pr: { color: '#0E1116', backgroundColor: '#E0AE45', fontSize: 9, fontWeight: '900', borderRadius: 4, paddingHorizontal: 3, alignSelf: 'flex-start', overflow: 'hidden', marginTop: 1 },
});
