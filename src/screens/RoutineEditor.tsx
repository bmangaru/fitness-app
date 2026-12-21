import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Nav } from '../../App';
import ExercisePicker from '../components/ExercisePicker';
import { Button, Card, Divider, Field, SectionLabel, TopBar, s as ui } from '../components/ui';
import { newId } from '../logic';
import { useData } from '../store';
import MuscleBadge from '../components/MuscleIcon';
import { C } from '../theme';
import type { Routine } from '../types';

export default function RoutineEditor({ id, nav }: { id: string | null; nav: Nav }) {
  const { data, update } = useData();
  const existing = data.routines.find((r) => r.id === id);
  const [draft, setDraft] = useState<Routine>(existing ?? { id: newId(), name: '', exerciseIds: [] });
  const [picking, setPicking] = useState(false);

  const move = (i: number, by: number) => {
    const list = [...draft.exerciseIds];
    const j = i + by;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    setDraft({ ...draft, exerciseIds: list });
  };

  const save = () => {
    const name = draft.name.trim();
    if (!name) return Alert.alert('Give it a name', 'For example "Push" or "Upper body".');
    const r = { ...draft, name };
    update((d) => ({ ...d, routines: existing ? d.routines.map((x) => (x.id === r.id ? r : x)) : [...d.routines, r] }));
    nav.back();
  };

  const remove = () =>
    Alert.alert(`Delete ${existing!.name}?`, 'Your past workouts stay in History.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          update((d) => ({ ...d, routines: d.routines.filter((x) => x.id !== existing!.id) }));
          nav.back();
        },
      },
    ]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top', 'bottom']}>
      <TopBar onBack={() => nav.back()} title={existing ? 'Edit routine' : 'New routine'} />
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 4, gap: 20 }} keyboardShouldPersistTaps="handled">
        <Field label="Name" value={draft.name} onChangeText={(t) => setDraft({ ...draft, name: t })} placeholder="Push" autoFocus={!existing} />

        <View style={{ gap: 8 }}>
          <SectionLabel>Exercises, in order</SectionLabel>
          <Card>
            {draft.exerciseIds.map((eid, i) => {
              const e = data.exercises.find((x) => x.id === eid);
              if (!e) return null;
              return (
                <View key={eid}>
                  {i > 0 ? <Divider /> : null}
                  <View style={ui.row}>
                    <MuscleBadge muscle={e.muscle} />
                    <Text style={[ui.rowText, { flex: 1 }]}>{e.name}</Text>
                    <Pressable onPress={() => move(i, -1)} hitSlop={6} accessibilityLabel={`Move ${e.name} up`} disabled={i === 0}>
                      <Ionicons name="chevron-up" size={22} color={i === 0 ? '#3A424E' : C.sub} />
                    </Pressable>
                    <Pressable onPress={() => move(i, 1)} hitSlop={6} accessibilityLabel={`Move ${e.name} down`} disabled={i === draft.exerciseIds.length - 1}>
                      <Ionicons name="chevron-down" size={22} color={i === draft.exerciseIds.length - 1 ? '#3A424E' : C.sub} />
                    </Pressable>
                    <Pressable
                      onPress={() => setDraft({ ...draft, exerciseIds: draft.exerciseIds.filter((x) => x !== eid) })}
                      hitSlop={6}
                      accessibilityLabel={`Remove ${e.name}`}
                    >
                      <Ionicons name="remove-circle" size={22} color={C.red} />
                    </Pressable>
                  </View>
                </View>
              );
            })}
            {draft.exerciseIds.length ? <Divider /> : null}
            <Pressable onPress={() => setPicking(true)} style={ui.row}>
              <Ionicons name="add-circle-outline" size={22} color={C.blue} />
              <Text style={[ui.rowText, { color: C.blue }]}>Add exercises</Text>
            </Pressable>
          </Card>
        </View>

        <Button label="Save" onPress={save} />
        {existing ? <Button label="Delete routine" kind="danger" onPress={remove} /> : null}
      </ScrollView>

      <ExercisePicker
        visible={picking}
        exclude={draft.exerciseIds}
        onClose={() => setPicking(false)}
        onPick={(ids) => {
          setPicking(false);
          setDraft((d) => ({ ...d, exerciseIds: [...d.exerciseIds, ...ids] }));
        }}
      />
    </SafeAreaView>
  );
}
