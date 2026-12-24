import { Ionicons } from '@expo/vector-icons';
import React, { useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Nav } from '../../App';
import CardioRounds from '../components/CardioRounds';
import DeleteWorkoutSheet from '../components/DeleteWorkoutSheet';
import Keypad, { Host, KeyField, useKeyTyping } from '../components/Keypad';
import MuscleBadge from '../components/MuscleIcon';
import SkippedRow, { PartialLine, ReasonTag } from '../components/SkippedRow';
import Face from '../components/Face';
import { feelLabel } from '../plan';
import SwipeRow from '../components/SwipeRow';
import { Card, Stat, TopBar } from '../components/ui';
import * as haptic from '../haptics';
import { FIELDS, FieldKey, Key, typedText } from '../keypad';
import { defaultTrack, isCardio, levelLabel } from '../library';
import { clock, counts, dayLabel, duration, filled, fmt, paceOf, workoutStats } from '../logic';
import { keypadIn, keypadOut, listEnter, listLayout } from '../motion';
import { bestsFor, compareToLast, workoutPRs } from '../progress';
import { useData } from '../store';
import { C } from '../theme';
import type { SetEntry, WorkoutExercise } from '../types';

const GOLD = '#E0AE45';
const KEY_OF = { w: 'weight', r: 'reps', sec: 'seconds', mi: 'miles', level: 'level', cal: 'calories' } as const;

/**
 * A saved workout, looked back on: sets, records and how each exercise compares with last time.
 * The name and note can be changed, sets can be fixed with Edit sets, and Delete warns first.
 */
export default function WorkoutDetailScreen({ id, nav }: { id: string; nav: Nav }) {
  const { data, update } = useData();
  const w = data.workouts.find((x) => x.id === id);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [draft, setDraft] = useState<WorkoutExercise[] | null>(null); // set while editing sets
  const [focus, setFocus] = useState<{ ei: number; si: number; f: FieldKey } | null>(null);
  const [scrollOn, setScrollOn] = useState(true);
  const keys = useKeyTyping();
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const contentRef = useRef<Host>(null);
  const fieldRefs = useRef(new Map<string, Host>());

  if (!w) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
        <TopBar onBack={() => nav.back()} title="Workout" />
      </SafeAreaView>
    );
  }
  const editing = !!draft;
  const exercises = draft ?? w.exercises;
  const stats = workoutStats(w);
  const prs = workoutPRs(w, data.workouts);
  const time = new Date(w.startedAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  const exOf = (eid: string) => data.exercises.find((e) => e.id === eid);

  const editNote = () =>
    Alert.prompt('Workout note', 'How did it go?', (t) => update((d) => ({ ...d, workouts: d.workouts.map((x) => (x.id === id ? { ...x, note: t.trim() } : x)) })), 'plain-text', w.note);
  const rename = () =>
    Alert.prompt('Workout name', undefined, (t) => t.trim() && update((d) => ({ ...d, workouts: d.workouts.map((x) => (x.id === id ? { ...x, name: t.trim() } : x)) })), 'plain-text', w.name);

  const reallyDelete = () => {
    setConfirming(null);
    haptic.thud();
    nav.back();
    update((d) => ({ ...d, workouts: d.workouts.filter((x) => x.id !== id) }));
  };

  // ---------------- Edit sets (Lift's keypad, no rest step) ----------------

  const startEditing = () => {
    haptic.tap();
    setDraft(w.exercises.map((e) => ({ ...e, sets: e.sets.filter(counts).map((s) => ({ ...s })) })));
  };
  const stopEditing = () => {
    setFocus(null);
    setDraft(null);
  };
  const saveEdits = () => {
    if (!draft) return;
    const cleaned = draft.map((e) => ({ ...e, sets: e.sets.filter(filled).map((s) => ({ ...s, done: true })) })).filter((e) => e.sets.length);
    if (!cleaned.length) {
      haptic.warn();
      return Alert.alert('Nothing left', 'A workout needs at least one set. To remove it completely, use Delete instead.');
    }
    haptic.success();
    update((d) => ({ ...d, workouts: d.workouts.map((x) => (x.id === id ? { ...x, exercises: cleaned } : x)) }));
    stopEditing();
  };
  const editSet = (ei: number, si: number, patch: Partial<SetEntry>) =>
    setDraft((l) => l && l.map((e, i) => (i !== ei ? e : { ...e, sets: e.sets.map((s, j) => (j !== si ? s : { ...s, ...patch })) })));
  const addSet = (ei: number) => {
    haptic.tap();
    setDraft((l) => l && l.map((e, i) => (i !== ei ? e : { ...e, sets: [...e.sets, { ...(e.sets[e.sets.length - 1] ?? { weight: 0, reps: 0 }), done: true }] })));
  };
  const removeSet = (ei: number, si: number) => {
    haptic.thud();
    setFocus(null);
    setDraft((l) => l && l.map((e, i) => (i !== ei ? e : { ...e, sets: e.sets.filter((_, j) => j !== si) })));
  };

  const here = editing && focus && exercises[focus.ei]?.sets[focus.si] ? focus : null;
  const flowFor = (ei: number): FieldKey[] => {
    const ex = exOf(exercises[ei].exerciseId);
    if (!isCardio(ex)) return ['w', 'r'];
    const t = ex?.track ?? defaultTrack(ex?.equipment ?? 'treadmill');
    return ['sec', ...(t.distance ? (['mi'] as const) : []), ...(t.level ? (['level'] as const) : []), ...(t.calories ? (['cal'] as const) : [])];
  };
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
        if (target && contentRef.current) target.measureLayout(contentRef.current, (_x, y) => scroll.current?.scrollTo({ y: Math.max(0, y - 150), animated: true }), () => {});
      }, 80);
  };
  const onKey = (k: Key) => {
    if (!here || here.f === 'rest') return;
    const { ei, si, f } = here;
    keys.key(k, FIELDS[f], (v) => editSet(ei, si, { [KEY_OF[f]]: v } as Partial<SetEntry>));
  };
  const isLast = () => {
    if (!here) return false;
    const flow = flowFor(here.ei);
    if (flow.indexOf(here.f) < flow.length - 1 || here.si + 1 < exercises[here.ei].sets.length) return false;
    return !exercises.slice(here.ei + 1).some((e) => e.sets.length);
  };
  const onAction = () => {
    if (!here) return;
    const flow = flowFor(here.ei);
    const at = flow.indexOf(here.f);
    if (at < flow.length - 1) return openField(here.ei, here.si, flow[at + 1]);
    if (here.si + 1 < exercises[here.ei].sets.length) return openField(here.ei, here.si + 1, flow[0]);
    for (let e = here.ei + 1; e < exercises.length; e++) if (exercises[e].sets.length) return openField(e, 0, flowFor(e)[0]);
    setFocus(null);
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

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top', 'bottom']}>
      <TopBar onBack={() => (editing ? stopEditing() : nav.back())} title={editing ? 'Edit sets' : undefined} />
      <ScrollView ref={scroll} scrollEnabled={scrollOn} contentContainerStyle={{ padding: 20, paddingTop: 0, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <View ref={contentRef} style={{ gap: 16 }}>
          <Pressable onPress={rename} disabled={editing} accessibilityRole="button" accessibilityLabel={`${w.name}. Rename workout`} style={{ gap: 2 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={{ color: C.text, fontSize: 30, fontWeight: '700', flexShrink: 1 }} numberOfLines={2}>
                {w.name}
              </Text>
              {editing ? null : <Ionicons name="pencil" size={16} color={C.sub} />}
            </View>
            <Text style={{ color: C.sub, fontSize: 14 }}>
              {dayLabel(w.startedAt)}
              {w.manual ? ' · added afterwards' : ` · ${time}`} · {duration(stats.seconds)}
            </Text>
            {w.offDay ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
                <Ionicons name="moon" size={13} color={C.purple} />
                <Text style={{ color: C.purple, fontSize: 13, fontWeight: '600' }}>Off day</Text>
              </View>
            ) : null}
          </Pressable>

          {editing ? null : (
            <>
              <Card style={{ padding: 18, flexDirection: 'row', gap: 12 }}>
                <Stat value={String(stats.sets)} label="Sets" />
                <Stat value={`${fmt(stats.volume)} lb`} label="Volume" color={C.green} />
                <Stat value={String(prs.length)} label={prs.length === 1 ? 'Record' : 'Records'} color={prs.length ? GOLD : C.text} />
              </Card>

              <Pressable onPress={editNote} accessibilityRole="button" accessibilityLabel={w.note ? `Note: ${w.note}. Edit note` : 'Add a note'} style={({ pressed }) => [st.noteBox, pressed && { opacity: 0.8 }]}>
                <Ionicons name="reader-outline" size={18} color={w.note ? C.sub : '#6B7482'} style={{ marginTop: 1 }} />
                <Text style={{ flex: 1, color: w.note ? C.text : '#6B7482', fontSize: 15, lineHeight: 21 }}>{w.note || 'Add a note: how did it go?'}</Text>
                <Ionicons name="pencil" size={14} color="#6B7482" style={{ marginTop: 3 }} />
              </Pressable>
            </>
          )}

          {exercises.map((we, ei) => {
            const ex = exOf(we.exerciseId);
            const cardio = isCardio(ex);
            const cmp = editing ? null : compareToLast(w, data.workouts, we.exerciseId);
            const sets = editing ? we.sets : we.sets.filter(counts);
            if (!editing && !sets.length) return null;
            return (
              <Card key={we.exerciseId + ei} style={{ padding: 14, gap: 6 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 4 }}>
                  <MuscleBadge muscle={ex?.muscle ?? 'other'} />
                  <Text style={{ color: C.text, fontSize: 17, fontWeight: '700', flex: 1 }} numberOfLines={1}>
                    {ex?.name ?? 'Deleted exercise'}
                  </Text>
                  {we.skip?.reason && !editing ? <ReasonTag reason={we.skip.reason} /> : null}
                  {we.feel && !editing ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }} accessibilityLabel={`Felt ${feelLabel(we.feel)}`}>
                      <Face id={we.feel} size={22} />
                      <Text style={{ color: C.sub, fontSize: 12, fontWeight: '600' }}>{feelLabel(we.feel)}</Text>
                    </View>
                  ) : null}
                </View>
                {we.skip && !editing ? <PartialLine skip={we.skip} done={sets.length} /> : null}

                {cardio ? (
                  editing ? (
                    <CardioRounds
                      exercise={ex}
                      sets={we.sets}
                      previous={[]}
                      best={bestsFor(data.workouts, we.exerciseId, w.id)}
                      live={false}
                      keypad={{
                        isOn: (si, f) => isOn(ei, si, f),
                        text: (si, f) => fieldText(ei, si, f),
                        old: (si, f) => isOld(ei, si, f),
                        open: (si, f) => openField(ei, si, f),
                        ref: (si, f) => refFor(`${ei}:${si}:${f}`),
                      }}
                      onSet={(si, patch) => editSet(ei, si, patch)}
                      onAdd={() => addSet(ei)}
                      onDelete={(si) => removeSet(ei, si)}
                      onSwipe={(a) => setScrollOn(!a)}
                    />
                  ) : (
                    <>
                      <View style={{ flexDirection: 'row' }}>
                        {['ROUND', 'TIME', 'MILES', 'PACE', levelLabel(ex?.equipment).toUpperCase()].map((h, k) => (
                          <Text key={h} style={[st.head, { flex: k === 0 ? 0.8 : k === 3 ? 1.3 : 1, textAlign: k === 0 ? 'left' : 'right' }]}>
                            {h}
                          </Text>
                        ))}
                      </View>
                      {sets.map((s, si) => (
                        <View key={si} style={{ flexDirection: 'row', paddingVertical: 4, alignItems: 'center' }}>
                          <View style={{ flex: 0.8, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            <Text style={{ color: C.text, fontWeight: '700' }}>{si + 1}</Text>
                            {prs.some((p) => p.set === s) ? <Text style={st.pr}>PR</Text> : null}
                          </View>
                          <Text style={[st.cell, { flex: 1, textAlign: 'right' }]}>{clock(s.seconds ?? 0)}</Text>
                          <Text style={[st.cell, { flex: 1, textAlign: 'right' }]}>{s.miles ? fmt(s.miles) : '—'}</Text>
                          <Text style={[st.cell, { flex: 1.3, textAlign: 'right', color: C.sub }]}>{paceOf(s) ? clock(Math.round(paceOf(s) as number)) : '—'}</Text>
                          <Text style={[st.cell, { flex: 1, textAlign: 'right', color: C.sub }]}>{s.level ? fmt(s.level) : '—'}</Text>
                        </View>
                      ))}
                    </>
                  )
                ) : (
                  <>
                    <View style={{ flexDirection: 'row' }}>
                      {['SET', 'LBS', 'REPS'].map((h, k) => (
                        <Text key={h} style={[st.head, { flex: 1, textAlign: k === 0 ? 'left' : 'center' }]}>
                          {h}
                        </Text>
                      ))}
                    </View>
                    {sets.map((s, si) =>
                      editing ? (
                        <Animated.View key={si} entering={listEnter} layout={listLayout}>
                          <SwipeRow onDelete={() => removeSet(ei, si)} onSwipe={(a) => setScrollOn(!a)}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44, paddingHorizontal: 4 }}>
                              <Text style={{ flex: 1, color: C.text, fontSize: 15, fontWeight: '700' }}>{si + 1}</Text>
                              {(['w', 'r'] as const).map((f) => (
                                <View key={f} style={{ flex: 1, alignItems: 'center' }}>
                                  <KeyField
                                    width={74}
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
                      ) : (
                        <View key={si} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 28 }}>
                          <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            <Text style={{ color: C.text, fontSize: 15, fontWeight: '700' }}>{si + 1}</Text>
                            {prs.some((p) => p.set === s) ? <Text style={st.pr}>PR</Text> : null}
                          </View>
                          <Text style={[st.cell, { flex: 1, textAlign: 'center' }]}>{fmt(s.weight)}</Text>
                          <Text style={[st.cell, { flex: 1, textAlign: 'center' }]}>{s.reps}</Text>
                        </View>
                      ),
                    )}
                    {editing ? (
                      <Animated.View layout={listLayout}>
                        <Pressable onPress={() => addSet(ei)} style={st.addSet} accessibilityRole="button">
                          <Ionicons name="add" size={18} color={C.text} />
                          <Text style={{ color: C.text, fontSize: 15, fontWeight: '600' }}>Add set</Text>
                        </Pressable>
                      </Animated.View>
                    ) : null}
                  </>
                )}

                {cmp?.line ? (
                  <View style={st.compare}>
                    {cmp.up === true ? <Ionicons name="arrow-up" size={14} color={C.green} /> : cmp.up === false ? <Ionicons name="arrow-down" size={14} color={C.sub} /> : null}
                    <Text style={{ flex: 1, color: cmp.up ? C.green : C.sub, fontSize: 13 }}>{cmp.line}</Text>
                  </View>
                ) : null}
              </Card>
            );
          })}

          {!editing && w.skipped?.length ? (
            <Card>
              {w.skipped.map((sk, i) => (
                <View key={`skip-${sk.exerciseId}-${i}`} style={i > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line } : undefined}>
                  <SkippedRow item={sk} name={exOf(sk.exerciseId)?.name ?? 'Deleted exercise'} />
                </View>
              ))}
            </Card>
          ) : null}

          {editing ? (
            <Text style={{ color: '#6B7482', fontSize: 12, textAlign: 'center' }}>Swipe a set left to remove it.</Text>
          ) : (
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
              <Pressable onPress={startEditing} style={({ pressed }) => [st.button, pressed && { opacity: 0.8 }]} accessibilityRole="button">
                <Text style={{ color: C.text, fontSize: 16, fontWeight: '600' }}>Edit sets</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  haptic.tap();
                  setConfirming(id);
                }}
                style={({ pressed }) => [st.button, pressed && { opacity: 0.8 }]}
                accessibilityRole="button"
              >
                <Text style={{ color: C.red, fontSize: 16, fontWeight: '600' }}>Delete</Text>
              </Pressable>
            </View>
          )}
        </View>
      </ScrollView>

      {here ? (
        <Animated.View key="keypad" entering={keypadIn} exiting={keypadOut}>
          <Keypad
            spec={FIELDS[here.f]}
            title={`${isCardio(exOf(exercises[here.ei].exerciseId)) ? 'ROUND' : 'SET'} ${here.si + 1} · `}
            flow={flowFor(here.ei).map((f) => ({ label: f === 'level' ? levelLabel(exOf(exercises[here.ei].exerciseId)?.equipment).toUpperCase() : FIELDS[f].label, on: f === here.f }))}
            hint={here.f === 'sec' ? '2030 = 20:30' : exOf(exercises[here.ei].exerciseId)?.name ?? ''}
            action={isLast() ? { label: 'Done', kind: 'go' } : { label: 'Next', kind: 'next' }}
            onKey={onKey}
            onAction={onAction}
            onHide={() => setFocus(null)}
          />
        </Animated.View>
      ) : editing ? (
        <View style={st.editBar}>
          <Pressable onPress={stopEditing} style={({ pressed }) => [st.button, pressed && { opacity: 0.8 }]} accessibilityRole="button">
            <Text style={{ color: C.text, fontSize: 16, fontWeight: '600' }}>Cancel</Text>
          </Pressable>
          <Pressable onPress={saveEdits} style={({ pressed }) => [st.button, { backgroundColor: C.green }, pressed && { opacity: 0.8 }]} accessibilityRole="button">
            <Text style={{ color: C.bg, fontSize: 16, fontWeight: '700' }}>Save changes</Text>
          </Pressable>
        </View>
      ) : null}

      <DeleteWorkoutSheet id={confirming} onCancel={() => setConfirming(null)} onDelete={reallyDelete} />
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  head: { color: C.sub, fontSize: 12, fontWeight: '700', letterSpacing: 0.6 },
  cell: { color: C.text, fontSize: 15 },
  pr: { color: C.bg, backgroundColor: GOLD, fontSize: 10, fontWeight: '900', borderRadius: 4, paddingHorizontal: 4, overflow: 'hidden' },
  compare: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 10, backgroundColor: '#13171D' },
  noteBox: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, minHeight: 48, paddingHorizontal: 14, paddingVertical: 13, borderRadius: 14, borderWidth: 1, borderColor: '#2A313B', backgroundColor: C.card },
  button: { flex: 1, height: 48, borderRadius: 14, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' },
  addSet: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 40, borderRadius: 12, backgroundColor: C.line, marginTop: 4 },
  editBar: { flexDirection: 'row', gap: 10, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 4 },
});
