import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Nav } from '../../App';
import { isMusicAvailable } from '../../modules/suite-music';
import { MiniPlayer } from '../components/NowPlaying';
import { Button, Card, Divider, GroupBadge, PageHeader, SectionLabel, s as ui } from '../components/ui';
import { useNow } from '../hooks';
import { ago, clock, counts, startWorkout } from '../logic';
import { useMusic } from '../music';
import * as haptic from '../haptics';
import { allowNotifications } from '../rest';
import { useData } from '../store';
import { C } from '../theme';
import type { Routine } from '../types';

export default function WorkoutScreen({ bottomInset, nav }: { bottomInset: number; nav: Nav }) {
  const { data, update } = useData();
  const active = data.active;
  const now = useNow(1000, !!active);
  const music = useMusic(isMusicAvailable);
  const playlist = data.settings.playlistName;

  const start = (name: string, routineId: string | null, exerciseIds: string[]) => {
    if (active) {
      Alert.alert('A workout is already going', 'Finish or cancel it before starting another.', [
        { text: 'OK', style: 'cancel' },
        { text: 'Open it', onPress: () => nav.open({ name: 'active' }) },
      ]);
      return;
    }
    haptic.tap();
    allowNotifications(); // asked once, the first time, for the rest timer alerts
    update((d) => ({ ...d, active: startWorkout(d, name, routineId, exerciseIds), rest: null }));
    nav.open({ name: 'active' });
  };

  const exName = (id: string) => data.exercises.find((e) => e.id === id)?.name;
  const lastRoutineDate = (r: Routine) => data.workouts.find((w) => w.routineId === r.id)?.startedAt ?? null;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 8, paddingBottom: bottomInset + 24, gap: 16 }}>
        <PageHeader title="Workout" onSetup={() => nav.open({ name: 'setup' })} />

        {active ? (
          <Pressable onPress={() => nav.open({ name: 'active' })} accessibilityRole="button">
            <Card style={{ padding: 18, gap: 14, borderWidth: 1, borderColor: C.blueChip }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: C.green }} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: C.text, fontSize: 18, fontWeight: '700' }}>{active.name}</Text>
                  <Text style={ui.rowSub}>
                    In progress · {clock((now - active.startedAt) / 1000)} · {active.exercises.reduce((n, e) => n + e.sets.filter(counts).length, 0)} sets done
                  </Text>
                </View>
              </View>
              <Button label="Resume workout" onPress={() => nav.open({ name: 'active' })} />
            </Card>
          </Pressable>
        ) : (
          <Button label="Start an empty workout" onPress={() => start('Workout', null, [])} />
        )}

        <View style={{ gap: 8 }}>
          <SectionLabel>Routines</SectionLabel>
          <Card>
            {data.routines.map((r, i) => {
              const first = data.exercises.find((e) => e.id === r.exerciseIds[0]);
              const last = lastRoutineDate(r);
              return (
                <View key={r.id}>
                  {i > 0 ? <Divider /> : null}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Start ${r.name}`}
                    onPress={() => start(r.name, r.id, r.exerciseIds.filter((id) => exName(id)))}
                    style={[ui.row, { paddingVertical: 14 }]}
                  >
                    <GroupBadge group={first?.group ?? 'other'} size={40} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={[ui.rowText, { fontWeight: '700', fontSize: 17 }]}>{r.name}</Text>
                      <Text style={ui.rowSub} numberOfLines={1}>
                        {r.exerciseIds.map(exName).filter(Boolean).join(', ') || 'No exercises yet'}
                      </Text>
                      <Text style={[ui.rowSub, { fontSize: 12 }]}>{last ? `Last done ${ago(last).toLowerCase()}` : 'Not done yet'}</Text>
                    </View>
                    <Ionicons name="play-circle" size={30} color={C.blue} />
                  </Pressable>
                </View>
              );
            })}
            {data.routines.length ? <Divider /> : null}
            <Pressable accessibilityRole="button" onPress={() => nav.open({ name: 'routine', id: null })} style={ui.row}>
              <Ionicons name="add-circle-outline" size={24} color={C.sub} />
              <Text style={[ui.rowText, { color: C.sub }]}>New routine</Text>
            </Pressable>
          </Card>
        </View>

        {isMusicAvailable ? (
          <View style={{ gap: 8 }}>
            <SectionLabel>Music</SectionLabel>
            <MiniPlayer state={music.state} playlist={playlist} onControl={music.control} onStart={() => music.play(playlist)} onOpen={() => nav.open({ name: 'music' })} />
          </View>
        ) : null}

        <RecentLine nav={nav} />
      </ScrollView>
    </SafeAreaView>
  );
}

/** "Last workout: Pull · yesterday", a quick way back into History. */
function RecentLine({ nav }: { nav: Nav }) {
  const { data } = useData();
  const w = data.workouts[0];
  if (!w) return null;
  return (
    <Pressable accessibilityRole="button" onPress={() => nav.open({ name: 'workout', id: w.id })} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginHorizontal: 4 }}>
      <Ionicons name="time-outline" size={16} color={C.sub} />
      <Text style={ui.rowSub}>
        Last workout: {w.name} · {ago(w.startedAt).toLowerCase()}
      </Text>
      <Ionicons name="chevron-forward" size={14} color={C.sub} />
    </Pressable>
  );
}

