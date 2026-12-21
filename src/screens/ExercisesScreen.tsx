import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Nav } from '../../App';
import MuscleBadge from '../components/MuscleIcon';
import SearchBox from '../components/SearchBox';
import { Group, Row } from '../components/SettingsList';
import { IconButton, TopBar } from '../components/ui';
import { EQUIPMENT, MUSCLE_ORDER, MUSCLES } from '../library';
import { clock } from '../logic';
import { useData } from '../store';
import { C } from '../theme';
import type { Exercise, Muscle } from '../types';

/**
 * Every exercise, searchable and filtered by muscle. The ones in your routines come first,
 * so the 60-odd you never use stay out of the way.
 */
export default function ExercisesScreen({ nav }: { nav: Nav }) {
  const { data } = useData();
  const [q, setQ] = useState('');
  const [muscle, setMuscle] = useState<Muscle | null>(null);

  const inRoutines = useMemo(() => new Set(data.routines.flatMap((r) => r.exerciseIds)), [data.routines]);
  const routineNames = (id: string) => data.routines.filter((r) => r.exerciseIds.includes(id)).map((r) => r.name);

  const counts = useMemo(() => {
    const m = new Map<Muscle, number>();
    for (const e of data.exercises) m.set(e.muscle, (m.get(e.muscle) ?? 0) + 1);
    return m;
  }, [data.exercises]);

  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const match = (e: Exercise) => {
    if (muscle && e.muscle !== muscle) return false;
    const hay = `${e.name} ${MUSCLES[e.muscle]?.label ?? ''} ${EQUIPMENT[e.equipment] ?? ''}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  };
  const list = data.exercises.filter(match).sort((a, b) => a.name.localeCompare(b.name));
  const yours = !words.length && !muscle ? list.filter((e) => inRoutines.has(e.id)) : [];

  const sub = (e: Exercise) =>
    [
      muscle ? null : MUSCLES[e.muscle]?.label,
      EQUIPMENT[e.equipment],
      ...routineNames(e.id),
      e.restSec != null ? `rest ${e.restSec ? clock(e.restSec) : 'off'}` : null,
    ]
      .filter(Boolean)
      .join(' · ');

  const row = (e: Exercise) => (
    <Row key={e.id} leading={<MuscleBadge muscle={e.muscle} />} title={e.name} sub={sub(e)} onPress={() => nav.open({ name: 'exercise', id: e.id })} />
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <TopBar onBack={() => nav.back()} title="Exercises" right={<IconButton name="add" label="New exercise" onPress={() => nav.open({ name: 'exercise', id: null })} />} />
      <View style={{ paddingHorizontal: 20, gap: 10, paddingBottom: 8 }}>
        <SearchBox value={q} onChange={setQ} placeholder={`Search ${data.exercises.length} exercises`} />
      </View>
      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 20, paddingBottom: 10 }} keyboardShouldPersistTaps="handled">
          <Chip label="All" count={data.exercises.length} on={!muscle} onPress={() => setMuscle(null)} />
          {MUSCLE_ORDER.filter((m) => counts.get(m)).map((m) => (
            <Chip key={m} label={MUSCLES[m].label} count={counts.get(m) ?? 0} on={muscle === m} onPress={() => setMuscle(muscle === m ? null : m)} />
          ))}
        </ScrollView>
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 6, paddingBottom: 40, gap: 22 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        {yours.length ? <Group label={`IN YOUR ROUTINES · ${yours.length}`}>{yours.map(row)}</Group> : null}
        {MUSCLE_ORDER.map((m) => {
          const group = list.filter((e) => e.muscle === m);
          if (!group.length) return null;
          return (
            <Group key={m} label={`${MUSCLES[m].label.toUpperCase()} · ${group.length}`}>
              {group.map(row)}
            </Group>
          );
        })}
        {!list.length ? (
          <View style={{ alignItems: 'center', gap: 12, paddingVertical: 20 }}>
            <Text style={{ color: C.sub, fontSize: 15 }}>No exercise matches “{q.trim()}”.</Text>
            <Pressable onPress={() => nav.open({ name: 'exercise', id: null })} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Ionicons name="add-circle-outline" size={20} color={C.blue} />
              <Text style={{ color: C.blue, fontSize: 16, fontWeight: '600' }}>Make a new one</Text>
            </Pressable>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function Chip({ label, count, on, onPress }: { label: string; count: number; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      style={{ height: 34, paddingHorizontal: 14, borderRadius: 999, backgroundColor: on ? C.text : C.card, flexDirection: 'row', alignItems: 'center', gap: 6 }}
    >
      <Text style={{ color: on ? C.bg : '#C3CAD5', fontSize: 14, fontWeight: '600' }}>{label}</Text>
      <Text style={{ color: on ? '#4A5260' : C.sub, fontSize: 13 }}>{count}</Text>
    </Pressable>
  );
}
