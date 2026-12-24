import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Nav } from '../../App';
import MedalPopup from '../components/MedalPopup';
import MuscleBadge from '../components/MuscleIcon';
import SkippedRow, { PartialLine, ReasonTag } from '../components/SkippedRow';
import { NextMedalRow, WeekRingView } from '../components/Progression';
import { Button, Card, Divider, SectionLabel, Stat, TopBar, s as ui } from '../components/ui';
import * as haptic from '../haptics';
import { cardioSummary, clock, duration, est1RM, finishWorkout, fmt, paceText, workoutStats } from '../logic';
import { isCardio } from '../library';
import { addWorkout, Earned, PR, previewWorkout } from '../progress';
import { endRest } from '../rest';
import { useData } from '../store';
import { C } from '../theme';

const GOLD = '#E0AE45';

export function prText(pr: PR) {
  if (pr.kind === 'distance' && pr.set) return `${fmt(pr.value)} mi in ${clock(pr.set.seconds ?? 0)} · longest yet`;
  if (pr.kind === 'pace' && pr.set) return `${paceText(pr.value)} over ${fmt(pr.set.miles ?? 0)} mi · fastest yet`;
  if (pr.kind === 'weight' && pr.set && pr.set.weight < 0) return `${fmt(-pr.set.weight)} lb help × ${pr.set.reps} · least help yet`;
  if (pr.kind === 'weight' && pr.set) return `${fmt(pr.set.weight)} lb × ${pr.set.reps} · heaviest yet`;
  if (pr.kind === 'reps' && pr.set) return `${pr.set.reps} reps · most yet`;
  if (pr.kind === '1rm' && pr.set) return `${fmt(pr.set.weight)} lb × ${pr.set.reps} · best est. 1RM, ${fmt(pr.value)} lb`;
  return `${fmt(pr.value)} lb in total · most volume yet`;
}

/** The summary after Finish: what you did, records, the week, Next medals, today's note, then Save. */
export default function FinishScreen({ nav, unfinished }: { nav: Nav; unfinished: 'complete' | 'discard' }) {
  const { data, update } = useData();
  const [note, setNote] = useState(data.active?.note ?? '');
  const [seeAll, setSeeAll] = useState(false);
  const [celebrate, setCelebrate] = useState<{ medals: Earned[]; id: string } | null>(null);
  // The finish time is fixed when this page opens.
  const preview = useMemo(() => (data.active ? finishWorkout(data.active, unfinished) : null), [unfinished]); // eslint-disable-line react-hooks/exhaustive-deps
  const what = useMemo(() => (preview ? previewWorkout(data.workouts, data.settings, preview) : null), [preview]); // eslint-disable-line react-hooks/exhaustive-deps

  // After saving, go straight back to the Workout tab: its ring already shows the new
  // workout, and this summary has already shown everything else.
  const backToWorkoutTab = () => nav.home('workout');

  if (celebrate) {
    return (
      <View style={{ flex: 1, backgroundColor: C.bg }}>
        <MedalPopup
          medals={celebrate.medals}
          onClose={backToWorkoutTab}
          onSeeMedals={() => {
            nav.home('workout');
            nav.open({ name: 'medals' });
          }}
        />
      </View>
    );
  }
  if (!preview || !what) return null;
  const stats = workoutStats(preview);
  const nameOf = (id: string) => data.exercises.find((e) => e.id === id)?.name ?? 'Exercise';

  const save = () => {
    const final = { ...preview, note: note.trim() };
    haptic.success();
    endRest();
    const r = addWorkout({ ...data, active: null, rest: null }, final);
    update(() => r.data);
    if (r.newlyEarned.length) setCelebrate({ medals: r.newlyEarned, id: final.id });
    else backToWorkoutTab();
  };

  // For test runs: nothing is saved, nothing shows in History or Progress.
  const discard = () => {
    haptic.warn();
    Alert.alert('Discard this workout?', 'Nothing from it will be saved.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Discard',
        style: 'destructive',
        onPress: () => {
          haptic.thud();
          endRest();
          update((d) => ({ ...d, active: null, rest: null }));
          nav.home('workout');
        },
      },
    ]);
  };

  const ring = what.ring;
  const rows = seeAll ? what.all : what.next;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top', 'bottom']}>
      <TopBar onBack={() => nav.back()} title="Workout done" />
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 4, gap: 16 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
        <View>
          <Text style={{ color: C.text, fontSize: 30, fontWeight: '700' }}>{preview.name}</Text>
          <Text style={{ color: C.sub, fontSize: 14 }}>Nice work. Here's what you did.</Text>
        </View>

        <Card style={{ padding: 18, flexDirection: 'row', gap: 12 }}>
          <Stat value={duration(stats.seconds)} label="Time" />
          <Stat value={String(stats.sets)} label="Sets" />
          <Stat value={`${fmt(stats.volume)} lb`} label="Volume" color={C.green} />
        </Card>

        {what.prs.length ? (
          <View style={{ gap: 8 }}>
            <SectionLabel>
              {what.prs.length} new personal record{what.prs.length > 1 ? 's' : ''}
            </SectionLabel>
            <Card>
              {what.prs.map((pr, i) => (
                <View key={pr.exerciseId}>
                  {i > 0 ? <Divider /> : null}
                  <View style={ui.row}>
                    <Ionicons name="trophy" size={22} color={GOLD} />
                    <View style={{ flex: 1 }}>
                      <Text style={ui.rowText}>{nameOf(pr.exerciseId)}</Text>
                      <Text style={ui.rowSub}>{prText(pr)}</Text>
                    </View>
                  </View>
                </View>
              ))}
            </Card>
          </View>
        ) : null}

        <Card style={{ padding: 16, flexDirection: 'row', alignItems: 'center', gap: 16 }}>
          <View style={{ alignItems: 'center', justifyContent: 'center' }}>
            <WeekRingView pct={ring.pct} size={64} stroke={8} />
            <Text style={{ position: 'absolute', color: C.text, fontSize: 15, fontWeight: '800' }}>
              {ring.done}/{ring.goal}
            </Text>
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ color: C.text, fontSize: 16, fontWeight: '700' }}>
              {ring.closed && !what.ringBefore.closed ? 'Weekly goal met!' : ring.closed ? `${ring.times >= 1.1 ? `${ring.times.toFixed(1)}×` : 'Goal met'} this week` : `${ring.left} more this week`}
            </Text>
            <Text style={ui.rowSub}>
              {ring.done} of {ring.goal} workouts this week
            </Text>
          </View>
        </Card>

        {rows.length ? (
          <View style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <SectionLabel>{seeAll ? 'All medals' : 'Next medals'}</SectionLabel>
              <Pressable onPress={() => setSeeAll(!seeAll)} hitSlop={8}>
                <Text style={{ color: C.blue, fontSize: 14, fontWeight: '600', marginRight: 4 }}>{seeAll ? 'Show less' : 'See all'}</Text>
              </Pressable>
            </View>
            <Card style={{ padding: 16, gap: 16 }}>
              {rows.map((r) => (
                <NextMedalRow key={r.id} row={r} />
              ))}
            </Card>
          </View>
        ) : null}

        <View style={{ gap: 8 }}>
          <SectionLabel>Exercises</SectionLabel>
          <Card>
            {preview.exercises.map((we, i) => {
              const ex = data.exercises.find((e) => e.id === we.exerciseId);
              const top = we.sets.reduce((a, b) => (est1RM(b) > est1RM(a) ? b : a));
              return (
                <View key={we.exerciseId + i}>
                  {i > 0 ? <Divider /> : null}
                  <View style={ui.row}>
                    <MuscleBadge muscle={ex?.muscle ?? 'other'} />
                    <View style={{ flex: 1 }}>
                      <Text style={ui.rowText}>{ex?.name ?? 'Exercise'}</Text>
                      <Text style={ui.rowSub}>{isCardio(ex) ? cardioSummary(we.sets) : we.sets.map((s) => `${fmt(s.weight)}×${s.reps}`).join('  ·  ')}</Text>
                      {we.skip ? <PartialLine skip={we.skip} done={we.sets.length} /> : null}
                    </View>
                    {we.skip?.reason ? <ReasonTag reason={we.skip.reason} /> : isCardio(ex) ? null : (
                      <Text style={[ui.rowSub, { color: C.faint }]}>
                        {fmt(top.weight)} × {top.reps}
                      </Text>
                    )}
                  </View>
                </View>
              );
            })}
            {(preview.skipped ?? []).map((sk, i) => (
              <View key={`skip-${sk.exerciseId}-${i}`}>
                {preview.exercises.length || i > 0 ? <Divider /> : null}
                <SkippedRow item={sk} name={nameOf(sk.exerciseId)} />
              </View>
            ))}
          </Card>
          {preview.skipped?.length || preview.exercises.some((e) => e.skip) ? (
            <Text style={{ color: C.sub, fontSize: 13, lineHeight: 18, marginHorizontal: 4 }}>Skipped sets don’t count as misses. Next time starts where you left off.</Text>
          ) : null}
        </View>

        <View style={{ gap: 8 }}>
          <SectionLabel>How did it go? (optional)</SectionLabel>
          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder="Felt strong, felt tired, gym was packed…"
            placeholderTextColor="#6B7482"
            multiline
            style={{ backgroundColor: C.card, color: C.text, fontSize: 16, borderRadius: 14, padding: 14, minHeight: 90, textAlignVertical: 'top' }}
          />
        </View>

        <Button label="Save workout" kind="go" onPress={save} />
        <Button label="Keep going" kind="secondary" onPress={() => nav.back()} />
        <Pressable onPress={discard} accessibilityRole="button" style={{ alignItems: 'center', paddingVertical: 12 }}>
          <Text style={{ color: C.red, fontSize: 16, fontWeight: '600' }}>Discard workout</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}
