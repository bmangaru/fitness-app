import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { tap } from '../haptics';
import { CARDIO_MACHINES, defaultTrack, EQUIPMENT, EQUIPMENT_ORDER, exerciseSub, MUSCLE_ORDER, MUSCLES } from '../library';
import { newId } from '../logic';
import { useData } from '../store';
import { C } from '../theme';
import type { Equipment, Exercise, Muscle } from '../types';
import Dropdown from './Dropdown';
import ExerciseForm, { FormValue } from './ExerciseForm';
import MuscleBadge from './MuscleIcon';
import { Button, Card, Divider, SectionLabel, s as ui } from './ui';

type Filter = 'all' | Muscle;
type EquipFilter = 'all' | Equipment;

/**
 * Pick one or more exercises. "Your exercises" (ones you've done or put in a routine) come first,
 * then everything by muscle. Filter by muscle and equipment, search by name, or create a new one.
 * With `replacing`, you pick just one to swap in, and the same muscle shows first.
 */
export default function ExercisePicker({
  visible,
  exclude = [],
  onClose,
  onPick,
  replacing,
}: {
  visible: boolean;
  exclude?: string[];
  onClose: () => void;
  onPick: (ids: string[]) => void;
  replacing?: { name: string; muscle: Muscle } | null;
}) {
  const { data, update } = useData();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [equip, setEquip] = useState<EquipFilter>('all');
  const [picked, setPicked] = useState<string[]>([]);
  const [draft, setDraft] = useState<FormValue | null>(null);
  const single = !!replacing;

  // Replacing: start on the same muscle, so the closest swaps are first.
  const replacingMuscle = replacing?.muscle;
  useEffect(() => {
    if (visible && replacingMuscle) setFilter(replacingMuscle);
  }, [visible, replacingMuscle]);

  const q = query.trim().toLowerCase();
  const yours = useMemo(() => {
    const ids = new Set<string>();
    for (const r of data.routines) r.exerciseIds.forEach((id) => ids.add(id));
    for (const w of data.workouts) w.exercises.forEach((e) => ids.add(e.exerciseId));
    return ids;
  }, [data.routines, data.workouts]);

  const matches = (e: Exercise) =>
    !exclude.includes(e.id) &&
    (filter === 'all' || e.muscle === filter) &&
    (equip === 'all' || e.equipment === equip) &&
    (!q || e.name.toLowerCase().includes(q) || EQUIPMENT[e.equipment]?.toLowerCase().includes(q) || MUSCLES[e.muscle]?.label.toLowerCase().includes(q));
  const list = data.exercises.filter(matches).sort((a, b) => a.name.localeCompare(b.name));
  const mine = list.filter((e) => yours.has(e.id));
  const exact = data.exercises.some((e) => e.name.toLowerCase() === q);

  const reset = () => {
    setQuery('');
    setPicked([]);
    setDraft(null);
    setFilter('all');
    setEquip('all');
  };
  const close = () => {
    reset();
    onClose();
  };
  const done = (ids: string[]) => {
    reset();
    onPick(ids);
  };
  const toggle = (id: string) => {
    tap();
    if (single) return setPicked((p) => (p[0] === id ? [] : [id]));
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  };
  // Equipment that's in the list for this muscle (cardio machines only with Cardio).
  const equipKeys = useMemo(() => {
    const present = new Set(data.exercises.filter((e) => filter === 'all' || e.muscle === filter).map((e) => e.equipment));
    return [...EQUIPMENT_ORDER, ...CARDIO_MACHINES].filter((k) => present.has(k));
  }, [data.exercises, filter]);

  const startCreate = () => setDraft(filter === 'cardio' ? { name: query.trim(), muscle: 'cardio', equipment: 'treadmill', track: defaultTrack('treadmill') } : { name: query.trim(), muscle: filter === 'all' ? 'chest' : filter, equipment: 'machine' });
  const create = () => {
    if (!draft) return;
    const name = draft.name.trim();
    if (!name) return Alert.alert('Give it a name', 'For example "Incline Hammer Press".');
    if (data.exercises.some((e) => e.name.toLowerCase() === name.toLowerCase())) return Alert.alert('Already in your list', `You already have "${name}".`);
    const e: Exercise = { id: newId(), name, muscle: draft.muscle, equipment: draft.equipment, cue: '', restSec: draft.muscle === 'cardio' ? 0 : null, ...(draft.muscle === 'cardio' ? { track: draft.track ?? defaultTrack(draft.equipment) } : {}) };
    update((d) => ({ ...d, exercises: [...d.exercises, e] }));
    done(single ? [e.id] : [...picked, e.id]);
  };

  const row = (e: Exercise, i: number) => {
    const on = picked.includes(e.id);
    return (
      <View key={e.id}>
        {i > 0 ? <Divider /> : null}
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => toggle(e.id)} style={ui.row}>
          <MuscleBadge muscle={e.muscle} />
          <View style={{ flex: 1 }}>
            <Text style={ui.rowText}>{e.name}</Text>
            <Text style={ui.rowSub}>{exerciseSub(e)}</Text>
          </View>
          <Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={on ? C.blue : '#4A5260'} />
        </Pressable>
      </View>
    );
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
      <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['bottom']}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 20, paddingBottom: 12 }}>
          <Pressable onPress={draft ? () => setDraft(null) : close} hitSlop={8}>
            <Text style={{ color: C.blue, fontSize: 16 }}>{draft ? 'Back' : 'Cancel'}</Text>
          </Pressable>
          <Text style={{ color: C.text, fontSize: 17, fontWeight: '700' }}>{draft ? 'New exercise' : single ? 'Replace exercise' : 'Add exercises'}</Text>
          <View style={{ width: 52 }} />
        </View>

        {draft ? (
          <>
            <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 4, gap: 20 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
              <ExerciseForm value={draft} onChange={(p) => setDraft({ ...draft, ...p })} autoFocus={!draft.name} />
            </ScrollView>
            <View style={{ paddingHorizontal: 20, paddingTop: 8 }}>
              <Button label="Create and add" onPress={create} />
            </View>
          </>
        ) : (
          <>
            <View style={{ paddingHorizontal: 20, paddingBottom: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.card, borderRadius: 14, paddingHorizontal: 12 }}>
                <Ionicons name="search" size={18} color={C.sub} />
                <TextInput
                  value={query}
                  onChangeText={setQuery}
                  placeholder="Search, or type a new one"
                  placeholderTextColor="#6B7482"
                  style={{ flex: 1, color: C.text, fontSize: 16, paddingVertical: 12 }}
                  autoCorrect={false}
                  returnKeyType="done"
                />
                {query ? (
                  <Pressable onPress={() => setQuery('')} hitSlop={8} accessibilityLabel="Clear search">
                    <Ionicons name="close-circle" size={18} color={C.sub} />
                  </Pressable>
                ) : null}
              </View>
            </View>
            {/* Two dropdowns side by side: muscle and equipment. */}
            <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 20, paddingBottom: 12 }}>
              <Dropdown
                label="Muscle"
                value={filter === 'all' ? 'All muscles' : MUSCLES[filter].label}
                selected={filter}
                onSelect={(k) => {
                  setFilter(k as Filter);
                  setEquip('all');
                }}
                options={[{ key: 'all', label: 'All muscles' }, ...MUSCLE_ORDER.map((m) => ({ key: m, label: MUSCLES[m].label, icon: <MuscleBadge muscle={m} size={26} /> }))]}
              />
              <Dropdown
                label="Equipment"
                value={equip === 'all' ? 'All' : EQUIPMENT[equip]}
                selected={equip}
                onSelect={(k) => setEquip(k as EquipFilter)}
                options={[{ key: 'all', label: 'All' }, ...equipKeys.map((k) => ({ key: k, label: EQUIPMENT[k] }))]}
              />
            </View>

            <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 24, gap: 16 }} keyboardShouldPersistTaps="handled">
              {replacing ? (
                <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start', backgroundColor: C.blueDeep, borderRadius: 14, padding: 12 }}>
                  <Ionicons name="swap-horizontal" size={20} color={C.blue} />
                  <Text style={{ flex: 1, color: C.blueSoft, fontSize: 13, lineHeight: 18 }}>
                    <Text style={{ fontWeight: '800' }}>Replacing {replacing.name}.</Text> Its place in the workout stays. Sets you haven’t done move over; done sets stay with {replacing.name}.
                  </Text>
                </View>
              ) : null}
              {q && !exact ? (
                <Card>
                  <Pressable onPress={startCreate} style={ui.row}>
                    <Ionicons name="add-circle" size={24} color={C.blue} />
                    <View style={{ flex: 1 }}>
                      <Text style={ui.rowText}>Create "{query.trim()}"</Text>
                      <Text style={ui.rowSub}>Pick its muscle and equipment</Text>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={C.sub} />
                  </Pressable>
                </Card>
              ) : null}

              {mine.length ? (
                <View style={{ gap: 8 }}>
                  <SectionLabel>Your exercises</SectionLabel>
                  <Card>{mine.map(row)}</Card>
                </View>
              ) : null}

              {MUSCLE_ORDER.map((m) => {
                const items = list.filter((e) => e.muscle === m && !yours.has(e.id));
                if (!items.length) return null;
                return (
                  <View key={m} style={{ gap: 8 }}>
                    <SectionLabel>{MUSCLES[m].label}</SectionLabel>
                    <Card>{items.map(row)}</Card>
                  </View>
                );
              })}

              {!list.length && !q ? <Text style={[ui.rowSub, { textAlign: 'center', marginTop: 20 }]}>Nothing here yet.</Text> : null}

              {!q ? (
                <Pressable onPress={startCreate} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 8 }}>
                  <Ionicons name="add" size={18} color={C.blue} />
                  <Text style={{ color: C.blue, fontSize: 15, fontWeight: '600' }}>New exercise</Text>
                </Pressable>
              ) : null}
            </ScrollView>

            <View style={{ paddingHorizontal: 20, paddingTop: 8 }}>
              <Button
                label={single ? (picked.length ? `Replace with ${data.exercises.find((e) => e.id === picked[0])?.name ?? 'it'}` : 'Pick one to swap in') : picked.length ? `Add ${picked.length} exercise${picked.length > 1 ? 's' : ''}` : 'Add exercises'}
                disabled={!picked.length}
                onPress={() => done(picked)}
              />
            </View>
          </>
        )}
      </SafeAreaView>
    </Modal>
  );
}
