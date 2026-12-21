import React, { useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Nav } from '../../App';
import { Button, Chip, Field, SectionLabel, TopBar, s as ui } from '../components/ui';
import { clock, newId } from '../logic';
import { useData } from '../store';
import { C, GROUPS } from '../theme';
import type { Exercise, Group } from '../types';

const REST: (number | null)[] = [null, 45, 60, 90, 120, 150, 180, 240, 0];

export default function ExerciseEditor({ id, nav }: { id: string | null; nav: Nav }) {
  const { data, update } = useData();
  const existing = data.exercises.find((e) => e.id === id);
  const [draft, setDraft] = useState<Exercise>(existing ?? { id: newId(), name: '', group: 'push', cue: '', restSec: null });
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
        <Field label="Name" value={draft.name} onChangeText={(t) => setDraft({ ...draft, name: t })} placeholder="Incline Press" autoFocus={!existing} />

        <View style={{ gap: 8 }}>
          <SectionLabel>Group</SectionLabel>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {(Object.keys(GROUPS) as Group[]).map((g) => (
              <Chip key={g} label={GROUPS[g].label} selected={draft.group === g} onPress={() => setDraft({ ...draft, group: g })} />
            ))}
          </View>
        </View>

        <View style={{ gap: 6 }}>
          <Field label="Cue" value={draft.cue} onChangeText={(t) => setDraft({ ...draft, cue: t })} placeholder="Seat one down from top" multiline />
          <Text style={[ui.rowSub, { marginHorizontal: 4 }]}>Shown under the name every time you do it.</Text>
        </View>

        <View style={{ gap: 8 }}>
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
        </View>

        <Button label="Save" onPress={save} />
        {existing ? <Button label="Delete exercise" kind="danger" onPress={remove} /> : null}
      </ScrollView>
    </SafeAreaView>
  );
}
