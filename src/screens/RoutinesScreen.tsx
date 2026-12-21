import React, { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Nav } from '../../App';
import MuscleBadge from '../components/MuscleIcon';
import SearchBox from '../components/SearchBox';
import { Group, Row } from '../components/SettingsList';
import { IconButton, TopBar } from '../components/ui';
import { ago } from '../logic';
import { useData } from '../store';
import { C } from '../theme';

/** Your routines, with search once there are enough of them to need it. */
export default function RoutinesScreen({ nav }: { nav: Nav }) {
  const { data } = useData();
  const [q, setQ] = useState('');
  const nameOf = (id: string) => data.exercises.find((e) => e.id === id)?.name;
  const lastDone = (id: string) => data.workouts.find((w) => w.routineId === id && w.finishedAt != null)?.startedAt ?? null;

  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const list = data.routines.filter((r) => {
    const hay = `${r.name} ${r.exerciseIds.map(nameOf).join(' ')}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <TopBar onBack={() => nav.back()} title="Routines" right={<IconButton name="add" label="New routine" onPress={() => nav.open({ name: 'routine', id: null })} />} />
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 4, paddingBottom: 40, gap: 16 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        {data.routines.length > 5 ? <SearchBox value={q} onChange={setQ} placeholder={`Search ${data.routines.length} routines`} /> : null}
        {list.length ? (
          <Group label={`${list.length} ROUTINE${list.length === 1 ? '' : 'S'}`}>
            {list.map((r) => {
              const first = data.exercises.find((e) => e.id === r.exerciseIds[0]);
              const last = lastDone(r.id);
              const names = r.exerciseIds.map(nameOf).filter(Boolean).join(', ');
              return (
                <Row
                  key={r.id}
                  leading={<MuscleBadge muscle={first?.muscle ?? 'other'} />}
                  title={r.name}
                  sub={`${names || 'No exercises yet'}\n${last ? `Last done ${ago(last).toLowerCase()}` : 'Not done yet'}`}
                  onPress={() => nav.open({ name: 'routine', id: r.id })}
                />
              );
            })}
          </Group>
        ) : (
          <View style={{ alignItems: 'center', paddingVertical: 24 }}>
            <Text style={{ color: C.sub, fontSize: 15, textAlign: 'center' }}>{data.routines.length ? `No routine matches “${q.trim()}”.` : 'No routines yet. Tap + to make one.'}</Text>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
