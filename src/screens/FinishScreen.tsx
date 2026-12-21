import React, { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Nav } from '../../App';
import { Button, Card, Divider, GroupBadge, SectionLabel, Stat, TopBar, s as ui } from '../components/ui';
import { duration, est1RM, finishWorkout, fmt, workoutStats } from '../logic';
import * as haptic from '../haptics';
import { endRest } from '../rest';
import { useData } from '../store';
import { C } from '../theme';

/** The summary after Finish: what you did, today's note, then Save. */
export default function FinishScreen({ nav, unfinished }: { nav: Nav; unfinished: 'complete' | 'discard' }) {
  const { data, update } = useData();
  const [note, setNote] = useState(data.active?.note ?? '');
  // The finish time is fixed when this page opens.
  const preview = useMemo(() => (data.active ? finishWorkout(data.active, unfinished) : null), [unfinished]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!preview) return null;
  const stats = workoutStats(preview);

  const save = () => {
    const final = { ...preview, note: note.trim() };
    haptic.success();
    endRest();
    update((d) => ({ ...d, workouts: [final, ...d.workouts], active: null, rest: null }));
    nav.home('history');
    nav.open({ name: 'workout', id: final.id });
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
                    <GroupBadge group={ex?.group ?? 'other'} />
                    <View style={{ flex: 1 }}>
                      <Text style={ui.rowText}>{ex?.name ?? 'Exercise'}</Text>
                      <Text style={ui.rowSub}>{we.sets.map((s) => `${fmt(s.weight)}×${s.reps}`).join('  ·  ')}</Text>
                    </View>
                    <Text style={[ui.rowSub, { color: C.faint }]}>
                      {fmt(top.weight)} × {top.reps}
                    </Text>
                  </View>
                </View>
              );
            })}
          </Card>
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
