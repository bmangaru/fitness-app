import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Nav } from '../../App';
import ExerciseForm from '../components/ExerciseForm';
import RepRange from '../components/RepRange';
import { Button, Chip, Field, SectionLabel, TopBar, s as ui } from '../components/ui';
import { clock, newId } from '../logic';
import { useData } from '../store';
import { C } from '../theme';
import type { Exercise, WeightKind } from '../types';

const KINDS: { id: WeightKind; label: string; hint: string }[] = [
  { id: 'weights', label: 'Weights', hint: 'Pounds and reps. Lift adds a rep each time, then weight.' },
  { id: 'bodyweight', label: 'Bodyweight', hint: 'Reps only. Lift adds a rep each time, then a set (up to 5) once every set reaches the top of the range.' },
  { id: 'assisted', label: 'Assisted', hint: 'You log how much the machine helps. Lift takes help off as you get stronger, and less help counts as a record.' },
];

const REST: (number | null)[] = [null, 45, 60, 90, 120, 150, 180, 240, 0];

export default function ExerciseEditor({ id, nav }: { id: string | null; nav: Nav }) {
  const { data, update } = useData();
  const existing = data.exercises.find((e) => e.id === id);
  const [draft, setDraft] = useState<Exercise>(existing ?? { id: newId(), name: '', muscle: 'chest', equipment: 'machine', cue: '', restSec: null });
  const used = !!existing && data.workouts.some((w) => w.exercises.some((e) => e.exerciseId === existing.id));
  const inActive = !!existing && !!data.active?.exercises.some((e) => e.exerciseId === existing.id);

  const save = () => {
    const name = draft.name.trim();
    if (!name) return Alert.alert('Give it a name', 'For example "Incline Press".');
    const clash = data.exercises.find((e) => e.id !== draft.id && e.name.toLowerCase() === name.toLowerCase());
    if (clash) return Alert.alert('Already in your list', `You already have "${clash.name}".`);
    const e = { ...draft, name, cue: draft.cue.trim() };
    update((d) => ({ ...d, exercises: existing ? d.exercises.map((x) => (x.id === e.id ? e : x)) : [...d.exercises, e] }));
    nav.back();
  };

  const remove = () => {
    if (used || inActive)
      return Alert.alert("Can't delete it", `${existing!.name} is in your ${inActive ? 'current workout' : 'history'}. You can rename it instead.`);
    Alert.alert(`Delete ${existing!.name}?`, 'It will also be taken out of your routines.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          update((d) => ({
            ...d,
            exercises: d.exercises.filter((x) => x.id !== existing!.id),
            routines: d.routines.map((r) => ({ ...r, exerciseIds: r.exerciseIds.filter((x) => x !== existing!.id) })),
          }));
          nav.back();
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top', 'bottom']}>
      <TopBar onBack={() => nav.back()} title={existing ? 'Edit exercise' : 'New exercise'} />
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 4, gap: 20 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
        <ExerciseForm value={draft} onChange={(p) => setDraft({ ...draft, ...p })} autoFocus={!existing} />

        <View style={{ gap: 6 }}>
          <Field label="Cue" value={draft.cue} onChangeText={(t) => setDraft({ ...draft, cue: t })} placeholder="Seat one down from top" multiline />
          <Text style={[ui.rowSub, { marginHorizontal: 4 }]}>Shown under the name every time you do it.</Text>
        </View>

        {draft.muscle === 'cardio' ? null : <View style={{ gap: 8 }}>
          <SectionLabel>Rest after each set</SectionLabel>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {REST.map((r) => (
              <Chip
                key={String(r)}
                label={r == null ? `Default (${clock(data.settings.restSec)})` : r === 0 ? 'No timer' : clock(r)}
                selected={draft.restSec === r}
                onPress={() => setDraft({ ...draft, restSec: r })}
              />
            ))}
          </View>
        </View>}

        {draft.muscle === 'cardio' ? null : (
          <View style={{ gap: 8 }}>
            <SectionLabel>Weight type</SectionLabel>
            <View style={{ flexDirection: 'row', gap: 4, backgroundColor: C.card, borderRadius: 12, padding: 4 }} accessibilityRole="radiogroup">
              {KINDS.map((k) => {
                const on = (draft.kind ?? 'weights') === k.id;
                return (
                  <Pressable
                    key={k.id}
                    onPress={() => {
                      if (used && (existing?.kind ?? 'weights') !== k.id && k.id === 'assisted')
                        Alert.alert('Heads up', `${draft.name || 'This exercise'} already has sets logged as weights. Assisted saves the help as the weight, so those older sets won't line up.`);
                      setDraft({ ...draft, kind: k.id === 'weights' ? undefined : k.id });
                    }}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on }}
                    style={{ flex: 1, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? C.text : 'transparent' }}
                  >
                    <Text style={{ color: on ? C.bg : C.sub, fontSize: 14, fontWeight: '700' }}>{k.label}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Text style={[ui.rowSub, { marginHorizontal: 4 }]}>{KINDS.find((k) => k.id === (draft.kind ?? 'weights'))!.hint}</Text>
          </View>
        )}

        {draft.muscle === 'cardio' ? null : (
          <View style={{ gap: 8 }}>
            <SectionLabel>Rep range</SectionLabel>
            <RepRange value={draft} onChange={(v) => setDraft({ ...draft, ...v })} />
          </View>
        )}

        <Button label="Save" onPress={save} />
        {existing ? <Button label="Delete exercise" kind="danger" onPress={remove} /> : null}
      </ScrollView>
    </SafeAreaView>
  );
}
