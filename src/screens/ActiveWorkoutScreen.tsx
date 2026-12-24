import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AppState, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Nav } from '../../App';
import { answerLiveRest, dingIfHeadphones, endLiveRest, readLiveRest } from '../../modules/lift-rest';
import { isMusicAvailable } from '../../modules/suite-music';
import ExercisePicker from '../components/ExercisePicker';
import { MiniPlayer } from '../components/NowPlaying';
import Animated, { LayoutAnimationConfig } from 'react-native-reanimated';
import CardioRounds from '../components/CardioRounds';
import { keypadIn, keypadOut, listEnter, listExit, listLayout } from '../motion';
import Keypad, { Host, KeyField, useKeyTyping } from '../components/Keypad';
import { FIELDS, FieldKey, Key, typedText } from '../keypad';
import RestChip from '../components/RestChip';
import Face from '../components/Face';
import WorkloadSheet from '../components/WorkloadSheet';
import ExerciseMenuSheet, { type ExerciseMenu } from '../components/ExerciseMenuSheet';
import SkipSheet from '../components/SkipSheet';
import PlateauCard from '../components/PlateauCard';
import { detectPlateau, type Plateau } from '../plateau';
import { suggestFeel } from '../suggest';
import { notesSummary } from '../notes';
import { exerciseDone, feelLabel, firstSets, nextTimeText, Plan, planIn, rangeOf, rangeText, restInfo, retarget, sessionsOf, setText, shortNext } from '../plan';
import SwipeRow from '../components/SwipeRow';
import { Button, IconButton, Pill } from '../components/ui';
import * as haptic from '../haptics';
import { useNow } from '../hooks';
import { bestFor, cardioText, checkSet, clock, counts, dayLabel, fmt, nextSet, previousFor, SKIP_LABEL, skipExercise, stepRest, unfinishedSets, unskipExercise } from '../logic';
import { defaultTrack, isCardio, levelLabel, MUSCLES } from '../library';
import { useMusic } from '../music';
import { bestsFor, setIsPR } from '../progress';
import { beginRest, endRest, moveRest } from '../rest';
import { useData } from '../store';
import MuscleBadge from '../components/MuscleIcon';
import { C } from '../theme';
import type { CoachChoice, Data, Exercise, Feel, Rest, SetEntry, SkipReason, WeightKind, Workout, WorkoutExercise } from '../types';

/** A set in the card's LAST · TODAY column: "110 × 10", "35 × 6" (help, under the HELP column) or "12" (bodyweight reps). */
function cellText(s: { weight: number; reps: number }, kind?: WeightKind) {
  if (kind === 'bodyweight') return `${s.reps} reps`;
  if (kind === 'assisted') return `${fmt(Math.abs(s.weight))} × ${s.reps}`;
  return `${fmt(s.weight)} × ${s.reps}`;
}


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
  const lastFeelCheck = useRef(0);
  const [askEi, setAskEi] = useState<number | null>(null);
  // Replace exercise: which card is being swapped out.
  const [replaceEi, setReplaceEi] = useState<number | null>(null);
  // The "…" menu and the "Skip today?" sheet: which card they're for.
  const [menuEi, setMenuEi] = useState<number | null>(null);
  const [skipEi, setSkipEi] = useState<number | null>(null);
  // What to open once the menu has fully closed (iOS can't show two pop-ups at once).
  const afterMenu = useRef<(() => void) | null>(null);
  // "Set 3 removed · Undo": what was removed and how to put it back, for about 5 seconds.
  const [undo, setUndo] = useState<{ text: string; restore: () => void; key: number } | null>(null);
  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo((u) => (u?.key === undo.key ? null : u)), 5000);
    return () => clearTimeout(t);
  }, [undo]);

  const rest = data.rest;
  const dataRef = useRef(data);
  dataRef.current = data;

  // Rest over while the app is open: a buzz and the chip goes back to gray. Also picks up
  // −30 / +30 / Skip pressed on the Lock Screen while the app was in the background.
  useEffect(() => {
    if (!rest) return;
    if (now >= rest.endsAt) {
      // "+30 sec more" on the Lock Screen after rest was over starts a short new rest.
      const saved = readLiveRest();
      if (saved && saved.endsAt > now + 500) {
        update((d) => (d.rest ? { ...d, rest: { ...d.rest, endsAt: saved.endsAt, totalSec: saved.totalSec || d.rest.totalSec } } : d));
        return;
      }
      // Skip on the Lock Screen wakes Lift in the background for a moment. Then the card must
      // stay, showing "Time for set 3 · try …"; it closes when you open Lift or start the next rest.
      if (AppState.currentState === 'active') {
        haptic.success();
        // Only right at the end, not when you reopen Lift long after.
        if (now - rest.endsAt < 3000) dingIfHeadphones();
        endLiveRest(); // the "Rest over" alert is left alone, it's going off now
      }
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

  // Back in Lift with no rest running: the green "Time for set 3" card has done its job.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active' && !dataRef.current.rest) endLiveRest();
    });
    return () => sub.remove();
  }, []);

  const closeChip = useCallback((o: boolean) => !o && setOpenChip(null), []);

  // Your bests per exercise, worked out once per change to History (not on every clock tick).
  const exerciseIds = (w?.exercises ?? []).map((e) => e.exerciseId).join(',');
  const bests = useMemo(() => {
    const m = new Map<string, ReturnType<typeof bestsFor>>();
    for (const id of exerciseIds.split(',').filter(Boolean)) m.set(id, bestsFor(data.workouts, id));
    return m;
  }, [data.workouts, exerciseIds]);

  // Today's targets for each lift: double progression, adjusted by how it last felt (src/plan.ts).
  const offDay = !!w?.offDay;
  const comebackSince = data.settings.comebackSince;
  const plans = useMemo(() => {
    const m = new Map<string, Plan | null>();
    for (const id of exerciseIds.split(',').filter(Boolean)) m.set(id, planIn(data, id, offDay));
    return m;
  }, [data.workouts, data.exercises, comebackSince, exerciseIds, offDay]); // eslint-disable-line react-hooks/exhaustive-deps

  // The plateau coach: an exercise with no new best in 3 sessions (src/plateau.ts).
  const plateaus = useMemo(() => {
    const m = new Map<string, Plateau | null>();
    for (const id of exerciseIds.split(',').filter(Boolean)) {
      const ex = data.exercises.find((e) => e.id === id);
      m.set(id, detectPlateau(ex, sessionsOf(data.workouts, id), ex?.coach));
    }
    return m;
  }, [data.workouts, data.exercises, exerciseIds]);

  // Off day switched, or a rep range changed: sets you haven't ticked or typed in follow the new targets.
  const seen = useRef(new Map<string, { weight: number; reps: number }[]>());
  useEffect(() => {
    const changes = new Map<string, { from: { weight: number; reps: number }[]; to: { weight: number; reps: number }[] }>();
    for (const [id, p] of plans) {
      const from = seen.current.get(id);
      if (!p) continue;
      seen.current.set(id, p.targets);
      if (from && JSON.stringify(from) !== JSON.stringify(p.targets)) changes.set(id, { from, to: p.targets });
    }
    if (!changes.size) return;
    update((d) =>
      d.active
        ? { ...d, active: { ...d.active, exercises: d.active.exercises.map((ex) => (changes.has(ex.exerciseId) ? { ...ex, sets: retarget(ex.sets, changes.get(ex.exerciseId)!.from, changes.get(ex.exerciseId)!.to) } : ex)) } }
        : d,
    );
  }, [plans, update]);

  // A face tapped on the Lock Screen while Lift was in the background.
  useEffect(() => {
    if (!w || now - lastFeelCheck.current < 1000) return;
    lastFeelCheck.current = now;
    const saved = readLiveRest();
    if (!saved?.feel || !saved.feelFor) return;
    const [wid, i] = saved.feelFor.split(':');
    const ei = Number(i);
    if (wid !== w.id || !w.exercises[ei] || w.exercises[ei].feel) return;
    const feel = saved.feel;
    update((d) => (d.active?.id === wid ? { ...d, active: { ...d.active, exercises: d.active.exercises.map((ex, j) => (j === ei ? { ...ex, feel } : ex)) } } : d));
    if (askEi === ei) setAskEi(null);
  }, [now, w, askEi, update]);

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
    const we = after.exercises[ei];
    const asks = !isCardio(exerciseOf(we.exerciseId)) && exerciseDone(we.sets) && !we.feel;
    beginRest(
      r.endsAt,
      sec,
      restInfo(after, ei, si, {
        nameOf,
        previousOf: (id) => previousFor(data.workouts, id),
        isCardio: (id) => isCardio(exerciseOf(id)),
        kindOf,
        totalSec: sec,
        lines: asks ? linesFor(after, ei) : undefined,
      }),
    );
  };

  const kindOf = (id: string): WeightKind => exerciseOf(id)?.kind ?? 'weights';

  /** The four "next time" lines for the Lock Screen, one per answer, and the face Lift suggests. */
  const linesFor = (wk: Workout, ei: number): Record<Feel, string> & { suggest: Feel | '' } => {
    const we = wk.exercises[ei];
    const ex = exerciseOf(we.exerciseId);
    const earlier = sessionsOf(data.workouts, we.exerciseId);
    const line = (f: Feel) => `next time ${ex?.name ?? 'this'} ${shortNext(ex, we.sets, f, earlier, !!wk.offDay)}`.trim();
    const plan = plans.get(we.exerciseId);
    const suggest = suggestFeel(we.sets, plan?.targets, ex?.kind ?? 'weights', plan ? null : ex ? rangeOf(ex) : null).feel ?? '';
    return { easy: line('easy'), right: line('right'), pushed: line('pushed'), much: line('much'), suggest };
  };

  // ---------------- How was it? ----------------

  const pickFeel = (ei: number, feel: Feel) => {
    edit((w) => ({ ...w, exercises: w.exercises.map((ex, i) => (i === ei ? { ...ex, feel } : ex)) }));
    if (rest?.exerciseIndex === ei) answerLiveRest(feel);
  };

  const askFor = (ei: number) => {
    const we = w.exercises[ei];
    if (!we) return null;
    const ex = exerciseOf(we.exerciseId);
    const done = we.sets.filter(counts);
    const top = done.length ? Math.max(...done.map((s) => s.weight)) : 0;
    const earlier = sessionsOf(data.workouts, we.exerciseId);
    const targets = plans.get(we.exerciseId)?.targets;
    const t = targets?.length ? targets.map((x) => x.reps) : [];
    const tText = !t.length ? '' : t.every((r) => r === t[0]) ? ` · target ${t[0]}` : ` · targets ${t.join(', ')}`;
    return {
      name: ex?.name ?? 'it',
      summary: `${ex?.kind === 'bodyweight' ? 'Bodyweight' : ex?.kind === 'assisted' ? `${fmt(-top)} lb help` : `${fmt(top)} lb`}${tText}`,
      feel: we.feel,
      next: (f: Feel) => nextTimeText(ex, we.sets, f, earlier, offDay),
      // No plan yet (first session): compare with the rep range instead.
      suggest: suggestFeel(we.sets, targets, ex?.kind ?? 'weights', plans.get(we.exerciseId) ? null : ex ? rangeOf(ex) : null),
    };
  };

  const toggleOffDay = () => {
    haptic.tap();
    edit((w) => ({ ...w, offDay: !w.offDay }));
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
      const we = after.exercises[ei];
      if (exerciseDone(we.sets) && !we.feel) setTimeout(() => setAskEi(ei), 350);
    };
    const { heaviest } = bestFor(data.workouts, w.exercises[ei].exerciseId);
    const warn = kindOf(w.exercises[ei].exerciseId) === 'weights' ? checkSet(set, heaviest) : null;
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
      exercises: w.exercises.map((ex, i) => {
        if (i !== ei) return ex;
        const t = plans.get(ex.exerciseId)?.targets[ex.sets.length];
        return { ...ex, sets: [...ex.sets, t ? { weight: t.weight, reps: t.reps, done: false } : nextSet(ex.sets, previousFor(d.workouts, ex.exerciseId))] };
      }),
    }));
  };

  /** Swiped away: no question asked, the swipe was the decision. Undo puts it back for 5 seconds. */
  const deleteSet = (ei: number, si: number) => {
    haptic.thud();
    setFocus(null);
    const removed = w.exercises[ei]?.sets[si];
    const exId = w.exercises[ei]?.exerciseId;
    edit(
      (w) => ({ ...w, exercises: w.exercises.map((ex, i) => (i !== ei ? ex : { ...ex, sets: ex.sets.filter((_, j) => j !== si) })) }),
      (r) => (r && r.exerciseIndex === ei && r.setIndex > si ? { ...r, setIndex: r.setIndex - 1 } : r),
    );
    if (!removed) return;
    const cardio = isCardio(exerciseOf(exId));
    setUndo({
      key: Date.now(),
      text: `${cardio ? 'Round' : 'Set'} ${si + 1} removed`,
      restore: () =>
        edit(
          (w) => ({ ...w, exercises: w.exercises.map((ex, i) => (i !== ei || ex.exerciseId !== exId ? ex : { ...ex, sets: [...ex.sets.slice(0, si), removed, ...ex.sets.slice(si)] })) }),
          (r) => (r && r.exerciseIndex === ei && r.setIndex >= si ? { ...r, setIndex: r.setIndex + 1 } : r),
        ),
    });
  };

  // ---------------- Exercises ----------------

  const addExercises = (ids: string[]) => {
    setPicking(false);
    if (!ids.length) return;
    haptic.tap();
    edit((w, d) => ({ ...w, exercises: [...w.exercises, ...ids.map((id) => ({ exerciseId: id, sets: firstSets(d, id, !!w.offDay) }))] }));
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

  /** Removed from the menu: gone at once, with Undo for 5 seconds instead of a question first. */
  const removeExercise = (ei: number) => {
    const removed = w.exercises[ei];
    if (!removed) return;
    haptic.thud();
    if (rest?.exerciseIndex === ei) endRest();
    edit(
      (w) => ({ ...w, exercises: w.exercises.filter((_, i) => i !== ei) }),
      (r) => (!r || r.exerciseIndex === ei ? null : r.exerciseIndex > ei ? { ...r, exerciseIndex: r.exerciseIndex - 1 } : r),
    );
    setUndo({
      key: Date.now(),
      text: `${nameOf(removed.exerciseId)} removed`,
      restore: () =>
        edit(
          (w) => ({ ...w, exercises: [...w.exercises.slice(0, ei), removed, ...w.exercises.slice(ei)] }),
          (r) => (r && r.exerciseIndex >= ei ? { ...r, exerciseIndex: r.exerciseIndex + 1 } : r),
        ),
    });
  };

  /**
   * Replace exercise: the new one takes this card's place. Sets you haven't done move over (today's
   * targets for the new one when it has history); done sets stay with the old one, just above it.
   */
  const replaceExercise = (ei: number, newId: string) => {
    setReplaceEi(null);
    const old = w.exercises[ei];
    if (!old || newId === old.exerciseId) return;
    haptic.tap();
    const done = old.sets.filter((s) => s.done);
    const open = old.sets.filter((s) => !s.done);
    edit(
      (w, d) => {
        const planned = planIn(d, newId, !!w.offDay);
        const sets = planned ? firstSets(d, newId, !!w.offDay) : open.length ? open.map((s) => ({ ...s, done: false, doneAt: undefined })) : firstSets(d, newId, !!w.offDay);
        const fresh: WorkoutExercise = { exerciseId: newId, sets };
        const list = [...w.exercises];
        if (done.length) list.splice(ei, 1, { ...old, sets: done }, fresh);
        else list.splice(ei, 1, fresh);
        return { ...w, exercises: list };
      },
      (r) => {
        if (!r) return r;
        if (done.length && r.exerciseIndex > ei) return { ...r, exerciseIndex: r.exerciseIndex + 1 };
        if (!done.length && r.exerciseIndex === ei) return null;
        return r;
      },
    );
    if (!done.length && rest?.exerciseIndex === ei) endRest();
  };

  /** The plateau coach's choice, saved on the exercise (counted from today's workout). */
  const coach = (id: string, choice: CoachChoice) => editExercise(id, { coach: { choice, at: w.startedAt } });

  const editExercise = (id: string, patch: Partial<Exercise>) =>
    update((d) => ({ ...d, exercises: d.exercises.map((e) => (e.id === id ? { ...e, ...patch } : e)) }));

  const exerciseMenu = (ei: number) => {
    if (!exerciseOf(w.exercises[ei]?.exerciseId)) return;
    haptic.tap();
    setFocus(null);
    setMenuEi(ei);
  };

  /** What the "…" menu shows for one card: tiles with a peek at each, and today's actions. */
  const menuFor = (ei: number): ExerciseMenu | null => {
    const we = w.exercises[ei];
    const ex = we && exerciseOf(we.exerciseId);
    if (!we || !ex) return null;
    const cardio = isCardio(ex);
    const prev = previousFor(data.workouts, ex.id);
    const top = prev.length ? prev.reduce((a, b) => (b.weight > a.weight || (b.weight === a.weight && b.reps > a.reps) ? b : a)) : null;
    const history = !top ? 'No history yet' : cardio ? 'Last time' : `${setText(top, ex.kind ?? 'weights')} last`;
    const notes = [ex.cue ? 'Cue' : '', notesSummary(ex.notes) ? 'setup' : ''].filter(Boolean).join(' · ') || 'Add a cue';
    const sets = we.skip ? we.skip.planned : we.sets.length;
    return {
      name: ex.name,
      muscle: ex.muscle,
      sub: cardio ? `${sets} round${sets === 1 ? '' : 's'}` : `Goal ${rangeText(ex)} reps · ${sets} set${sets === 1 ? '' : 's'}`,
      index: ei,
      count: w.exercises.length,
      history,
      rangeLabel: cardio ? 'Settings' : 'Rep range',
      range: cardio ? 'Tracking' : `${rangeText(ex)} · ${clock(restFor(ex))}`,
      notes: notes.charAt(0).toUpperCase() + notes.slice(1),
      muscleWord: (MUSCLES[ex.muscle]?.label ?? 'similar').toLowerCase(),
      skipped: !!we.skip,
    };
  };

  /** Skip today: done sets stay, the rest come off (kept for Undo). It stays in the routine. */
  const skipNow = (ei: number, reason?: SkipReason, note?: string) => {
    setSkipEi(null);
    haptic.thud();
    edit((w) => skipExercise(w, ei, reason, note));
  };

  const unskip = (ei: number) => {
    haptic.tap();
    edit((w) => unskipExercise(w, ei));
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
    const wr: FieldKey[] = ex?.kind === 'bodyweight' ? ['r'] : ['w', 'r'];
    return setOf(ei, si)?.done || restFor(ex) <= 0 ? wr : [...wr, 'rest'];
  };

  const valueAt = (ei: number, si: number, f: FieldKey): number => {
    const s = setOf(ei, si);
    if (!s) return 0;
    switch (f) {
      // Assisted: the help is saved as a negative weight but typed and shown as a plain number.
      case 'w': return kindOf(w.exercises[ei].exerciseId) === 'assisted' ? -s.weight : s.weight;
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
    const val = f === 'w' && kindOf(w.exercises[ei].exerciseId) === 'assisted' ? -Math.abs(v) : v;
    editSet(ei, si, { [key]: val } as Partial<SetEntry>);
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
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Pressable onPress={rename} accessibilityRole="button" accessibilityLabel="Rename workout" style={{ flex: 1 }}>
            <Text style={{ color: C.text, fontSize: 30, fontWeight: '700' }} numberOfLines={1}>
              {w.name}
            </Text>
            <Text style={{ color: C.sub, fontSize: 14 }}>{dayLabel(w.startedAt)}</Text>
          </Pressable>
          <Pressable
            onPress={toggleOffDay}
            accessibilityRole="switch"
            accessibilityState={{ checked: offDay }}
            accessibilityLabel="Off day"
            style={[st.offPill, offDay && st.offPillOn]}
          >
            <Face id="off" size={20} />
            <Text style={{ color: offDay ? '#E4D4FF' : C.sub, fontSize: 13, fontWeight: '700' }}>Off day</Text>
          </Pressable>
        </View>

        {offDay ? (
          <Animated.View entering={listEnter} exiting={listExit} style={st.offBanner}>
            <Face id="off" size={36} animate />
            <Text style={{ flex: 1, color: '#E4D4FF', fontSize: 13, lineHeight: 18 }}>
              <Text style={{ fontWeight: '800' }}>Off day: go easy, it still counts.</Text> Targets stay at last time’s numbers. Nothing today lowers your plan, but anything you beat still moves you up.
            </Text>
          </Animated.View>
        ) : null}

        {/* Cards already on screen when the page opens don't fade in; new ones do. */}
        <LayoutAnimationConfig skipEntering>
        {w.exercises.map((we, ei) => {
          const ex = exerciseOf(we.exerciseId);
          const previous = previousFor(data.workouts, we.exerciseId);
          const best = bests.get(we.exerciseId) ?? bestsFor(data.workouts, we.exerciseId);
          const plan = plans.get(we.exerciseId) ?? null;
          // Keyed by exercise (and which copy of it), so moving or removing a card animates it.
          const copy = w.exercises.slice(0, ei).filter((x) => x.exerciseId === we.exerciseId).length;
          // Skipped with nothing done: folded down to one line, with Undo.
          if (we.skip && !we.sets.length) {
            return (
              <Animated.View
                key={`${we.exerciseId}-${copy}`}
                entering={listEnter}
                exiting={listExit}
                layout={listLayout}
                style={[st.card, st.skippedCard]}
                onLayout={(e) => (cardY.current[ei] = e.nativeEvent.layout.y)}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <View style={st.skipBadge}>
                    <Ionicons name="play-skip-forward" size={17} color={C.sub} />
                  </View>
                  <Pressable onPress={() => exerciseMenu(ei)} style={{ flex: 1, gap: 4 }} accessibilityRole="button" accessibilityLabel={`${ex?.name ?? 'Exercise'} skipped${we.skip.reason ? `, ${SKIP_LABEL[we.skip.reason]}` : ''}. Options`}>
                    <Text style={{ color: C.sub, fontSize: 16, fontWeight: '700' }} numberOfLines={1}>
                      {ex?.name ?? 'Deleted exercise'}
                    </Text>
                    <SkipTags skip={we.skip} />
                  </Pressable>
                  <Pressable onPress={() => unskip(ei)} hitSlop={10} accessibilityRole="button" accessibilityLabel={`Undo skip for ${ex?.name ?? 'this exercise'}`}>
                    <Text style={{ color: C.blue, fontSize: 15, fontWeight: '600' }}>Undo</Text>
                  </Pressable>
                </View>
                {we.skip.note ? <Text style={st.skipNote} numberOfLines={2}>{we.skip.note}</Text> : null}
              </Animated.View>
            );
          }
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
                  <Pressable onPress={() => ex && nav.open({ name: 'exerciseHistory', id: ex.id })} disabled={!ex} accessibilityRole="button" accessibilityHint="Opens its history">
                    <Text style={{ color: C.text, fontSize: 17, fontWeight: '700' }} numberOfLines={1}>
                      {ex?.name ?? 'Deleted exercise'}
                    </Text>
                  </Pressable>
                  {ex?.cue ? <Text style={{ color: C.sub, fontSize: 13 }}>{ex.cue}</Text> : null}
                  {ex && !isCardio(ex) ? (
                    <Pressable onPress={() => nav.open({ name: 'exercise', id: ex.id })} hitSlop={6} accessibilityRole="button" accessibilityLabel={`Goal ${rangeText(ex)} reps. Change rep range`}>
                      <Text style={{ color: C.blue, fontSize: 13, fontWeight: '600' }}>Goal {rangeText(ex)} reps</Text>
                    </Pressable>
                  ) : null}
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

              {we.skip ? (
                <View style={{ gap: 6, marginTop: 8 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <SkipTags skip={we.skip} done={we.sets.length} />
                    <View style={{ flex: 1 }} />
                    <Pressable onPress={() => unskip(ei)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Undo skip">
                      <Text style={{ color: C.blue, fontSize: 14, fontWeight: '600' }}>Undo</Text>
                    </Pressable>
                  </View>
                  {we.skip.note ? <Text style={st.skipNote} numberOfLines={2}>{we.skip.note}</Text> : null}
                </View>
              ) : null}

              {(() => {
                const pl = plateaus.get(we.exerciseId);
                if (we.skip || !pl || !ex || offDay || plan?.kind === 'comeback' || plan?.kind === 'light') return null;
                return (
                  <PlateauCard
                    plateau={pl}
                    onLight={() => coach(ex.id, 'light')}
                    onSwap={() => {
                      coach(ex.id, 'swap');
                      setFocus(null);
                      setReplaceEi(ei);
                    }}
                    onKeep={() => coach(ex.id, 'keep')}
                  />
                );
              })()}

              {plan?.kind === 'light' ? (
                <View style={[st.note, { backgroundColor: '#332B14' }]}>
                  <Ionicons name="arrow-down-circle-outline" size={18} color="#F2C14E" />
                  <Text style={[st.noteText, { color: '#FBE7A8' }]}>{plan.note}</Text>
                </View>
              ) : plan?.comeback ? (
                <View style={[st.note, { backgroundColor: '#10302E' }]}>
                  <Ionicons name="sunny-outline" size={18} color="#3FD0C9" />
                  <Text style={[st.noteText, { color: '#BFF2EC' }]}>
                    <Text style={{ fontWeight: '800' }}>Getting back in · session {plan.comeback.session} of {plan.comeback.of}.</Text> {offDay ? '' : plan.note}
                  </Text>
                </View>
              ) : plan && !offDay && !we.skip ? (
                <View style={st.note}>
                  <Ionicons name="trending-up" size={18} color={C.blue} />
                  <Text style={st.noteText}>{plan.note}</Text>
                </View>
              ) : null}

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
                <Text style={[st.head, { flex: 1 }]}>{plan ? 'LAST · TODAY' : 'PREVIOUS'}</Text>
                {ex?.kind === 'bodyweight' ? null : <Text style={[st.head, { width: 74, textAlign: 'center' }]}>{ex?.kind === 'assisted' ? 'HELP' : 'LBS'}</Text>}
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
                      {plan?.targets[si] ? (
                        <View style={{ flex: 1 }}>
                          <Text style={{ color: '#6B7482', fontSize: 12 }} numberOfLines={1}>
                            {p ? `Last ${cellText(p, ex?.kind)}` : 'New set'}
                          </Text>
                          <Text style={{ color: offDay ? C.purple : plan.kind === 'light' ? '#F2C14E' : C.blue, fontSize: 13, fontWeight: '700' }} numberOfLines={1}>
                            {offDay ? 'Match' : plan.kind === 'light' ? 'Light' : 'Try'} {cellText(plan.targets[si], ex?.kind)}
                          </Text>
                        </View>
                      ) : (
                        <Text style={{ flex: 1, color: '#6B7482', fontSize: 14 }} numberOfLines={1}>
                          {p ? cellText(p, ex?.kind) : '—'}
                        </Text>
                      )}
                      {ex?.kind === 'bodyweight' ? null : (
                      <View style={{ width: 74, alignItems: 'center' }}>
                        <KeyField
                          width={66}
                          text={fieldText(ei, si, 'w')}
                          placeholder="0"
                          active={!!here && here.ei === ei && here.si === si && here.f === 'w'}
                          dim={isOld(ei, si, 'w') ? 'old' : s.done ? 'done' : undefined}
                          onPress={() => openField(ei, si, 'w')}
                          label={`Set ${si + 1} ${ex?.kind === 'assisted' ? 'pounds of help' : 'pounds'}`}
                          fieldRef={refFor(`${ei}:${si}:w`)}
                        />
                      </View>
                      )}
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

              {we.skip
                ? Array.from({ length: Math.max(0, we.skip.planned - we.sets.length) }, (_, k) => (
                    <View key={`skip-${k}`} style={[st.row, st.setRow, { backgroundColor: '#161A20' }]} accessible accessibilityLabel={`Set ${we.sets.length + k + 1} skipped`}>
                      <Text style={{ width: 34, color: '#5B6472', fontSize: 15, fontWeight: '700' }}>{we.sets.length + k + 1}</Text>
                      <Text style={{ flex: 1, color: '#5B6472', fontSize: 14 }}>Skipped</Text>
                      <View style={{ width: 40, alignItems: 'center' }}>
                        <Ionicons name="play-skip-forward" size={15} color="#5B6472" />
                      </View>
                    </View>
                  ))
                : null}

              <Animated.View layout={listLayout}>
              {we.skip ? null : (
              <Pressable onPress={() => addSet(ei)} style={st.addSet} accessibilityRole="button">
                <Ionicons name="add" size={18} color={C.text} />
                <Text style={{ color: C.text, fontSize: 15, fontWeight: '600' }}>Add set</Text>
              </Pressable>
              )}
              {exerciseDone(we.sets) ? (
                <Pressable onPress={() => setAskEi(ei)} style={st.feelRow} accessibilityRole="button" accessibilityLabel={we.feel ? `Felt ${feelLabel(we.feel)}. Change` : 'How was it?'}>
                  {we.feel ? <Face id={we.feel} size={24} /> : <Ionicons name="happy-outline" size={20} color={C.sub} />}
                  <Text style={{ flex: 1, color: we.feel ? C.text : C.sub, fontSize: 14, fontWeight: '600' }}>{we.feel ? feelLabel(we.feel) : 'How was it?'}</Text>
                  <Text style={{ color: C.blue, fontSize: 13, fontWeight: '600' }}>{we.feel ? 'Change' : 'Answer'}</Text>
                </Pressable>
              ) : null}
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

      <WorkloadSheet ask={askEi != null ? askFor(askEi) : null} onPick={(f) => askEi != null && pickFeel(askEi, f)} onClose={() => setAskEi(null)} />

      <ExerciseMenuSheet
        menu={menuEi != null ? menuFor(menuEi) : null}
        onClose={() => {
          afterMenu.current = null;
          setMenuEi(null);
        }}
        onHidden={() => {
          const next = afterMenu.current;
          afterMenu.current = null;
          if (next) setTimeout(next, 120);
        }}
        onHistory={() => {
          const id = menuEi != null ? w.exercises[menuEi]?.exerciseId : undefined;
          setMenuEi(null);
          if (id) nav.open({ name: 'exerciseHistory', id });
        }}
        onRange={() => {
          const id = menuEi != null ? w.exercises[menuEi]?.exerciseId : undefined;
          setMenuEi(null);
          if (id) nav.open({ name: 'exercise', id });
        }}
        onNotes={() => {
          const id = menuEi != null ? w.exercises[menuEi]?.exerciseId : undefined;
          setMenuEi(null);
          if (id) nav.open({ name: 'setupNotes', id });
        }}
        onSkip={() => {
          const ei = menuEi;
          if (ei != null) afterMenu.current = () => setSkipEi(ei);
          setMenuEi(null);
        }}
        onUnskip={() => {
          if (menuEi != null) unskip(menuEi);
          setMenuEi(null);
        }}
        onReplace={() => {
          const ei = menuEi;
          if (ei != null) afterMenu.current = () => setReplaceEi(ei);
          setMenuEi(null);
        }}
        onMove={(by) => {
          if (menuEi == null) return;
          const j = menuEi + by;
          if (j < 0 || j >= w.exercises.length) return;
          moveExercise(menuEi, by);
          setMenuEi(j);
        }}
        onRemove={() => {
          const ei = menuEi;
          setMenuEi(null);
          if (ei != null) removeExercise(ei);
        }}
      />

      <SkipSheet
        target={(() => {
          const we = skipEi != null ? w.exercises[skipEi] : undefined;
          const ex = we && exerciseOf(we.exerciseId);
          if (!we || !ex) return null;
          return {
            name: ex.name,
            muscle: ex.muscle,
            sub: isCardio(ex) ? `${we.sets.length} rounds` : `Goal ${rangeText(ex)} reps · ${we.sets.length} sets`,
            done: we.sets.filter((x) => x.done).length,
            planned: we.sets.length,
          };
        })()}
        onSkip={(reason, note) => skipEi != null && skipNow(skipEi, reason, note)}
        onClose={() => setSkipEi(null)}
      />

      <ExercisePicker visible={picking} exclude={w.exercises.map((e) => e.exerciseId)} onClose={() => setPicking(false)} onPick={addExercises} />

      <ExercisePicker
        visible={replaceEi != null}
        exclude={w.exercises.map((e) => e.exerciseId)}
        replacing={replaceEi != null && w.exercises[replaceEi] ? { name: nameOf(w.exercises[replaceEi].exerciseId), muscle: exerciseOf(w.exercises[replaceEi].exerciseId)?.muscle ?? 'other' } : null}
        onClose={() => setReplaceEi(null)}
        onPick={(ids) => replaceEi != null && ids[0] && replaceExercise(replaceEi, ids[0])}
      />

      {undo ? (
        <Animated.View key={undo.key} entering={listEnter} exiting={listExit} style={st.undo} pointerEvents="box-none">
          <View style={st.undoBar}>
            <Ionicons name="trash-outline" size={17} color={C.sub} />
            <Text style={{ flex: 1, color: C.text, fontSize: 15, fontWeight: '600' }} numberOfLines={1}>
              {undo.text}
            </Text>
            <Pressable
              onPress={() => {
                haptic.tap();
                undo.restore();
                setUndo(null);
              }}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={`Undo: ${undo.text}`}
            >
              <Text style={{ color: C.blue, fontSize: 15, fontWeight: '800' }}>Undo</Text>
            </Pressable>
          </View>
        </Animated.View>
      ) : null}
    </SafeAreaView>
  );
}

/** "Skipped · Sore" or "2 of 3 sets · Rest skipped · No time": small tags on a skipped card. */
export function SkipTags({ skip, done = 0 }: { skip: { reason?: SkipReason; planned: number }; done?: number }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {done ? (
        <>
          <Text style={[st.tag, { color: C.green, backgroundColor: C.greenDeep }]}>
            {done} of {skip.planned} sets
          </Text>
          <Text style={[st.tag, { color: C.sub, backgroundColor: C.line }]}>Rest skipped</Text>
        </>
      ) : (
        <Text style={[st.tag, { color: C.sub, backgroundColor: C.line }]}>Skipped</Text>
      )}
      {skip.reason ? <Text style={[st.tag, { color: C.orange, backgroundColor: C.orangeDeep }]}>{SKIP_LABEL[skip.reason]}</Text> : null}
    </View>
  );
}

const st = StyleSheet.create({
  skippedCard: { backgroundColor: '#161A20', paddingVertical: 12 },
  skipBadge: { width: 36, height: 36, borderRadius: 10, backgroundColor: C.line, alignItems: 'center', justifyContent: 'center' },
  tag: { fontSize: 12, fontWeight: '700', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3, overflow: 'hidden' },
  skipNote: { color: C.sub, fontSize: 13, lineHeight: 18, fontStyle: 'italic' },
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
  offPill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 6, paddingRight: 12, height: 34, borderRadius: 17, backgroundColor: C.line, borderWidth: 1.5, borderColor: 'transparent' },
  offPillOn: { backgroundColor: C.purpleDeep, borderColor: C.purple },
  offBanner: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.purpleDeep, borderRadius: 16, padding: 12 },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, backgroundColor: C.blueDeep, borderRadius: 12, padding: 10, marginTop: 8 },
  noteText: { flex: 1, color: C.blueSoft, fontSize: 13, lineHeight: 18 },
  feelRow: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 44, paddingHorizontal: 12, borderRadius: 12, backgroundColor: '#20262F', marginTop: 8 },
  undo: { position: 'absolute', left: 16, right: 16, bottom: 96 },
  undoBar: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#2A2F38', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 12, shadowOffset: { width: 0, height: 6 } },
  pr: { color: '#0E1116', backgroundColor: '#E0AE45', fontSize: 9, fontWeight: '900', borderRadius: 4, paddingHorizontal: 3, alignSelf: 'flex-start', overflow: 'hidden', marginTop: 1 },
});
