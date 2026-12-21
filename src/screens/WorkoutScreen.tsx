import { Ionicons } from '@expo/vector-icons';
import React, { useMemo } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Nav } from '../../App';
import { isMusicAvailable } from '../../modules/suite-music';
import { MiniPlayer } from '../components/NowPlaying';
import { Button, Card, Divider, PageHeader, SectionLabel, s as ui } from '../components/ui';
import { useNow } from '../hooks';
import { ago, clock, counts, startWorkout } from '../logic';
import { useMusic } from '../music';
import { monthKeyOf, monthProgress, TIER_LABEL, weekRing, weekStreak } from '../progress';
import { WeekRingView } from '../components/Progression';
import * as haptic from '../haptics';
import { allowNotifications } from '../rest';
import { useData } from '../store';
import MuscleBadge from '../components/MuscleIcon';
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

        <ThisWeek nav={nav} />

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
                    <MuscleBadge muscle={first?.muscle ?? 'other'} size={40} />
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


/** The weekly ring, the streak and this month's medal. Tap for all medals. */
function ThisWeek({ nav }: { nav: Nav }) {
  const { data } = useData();
  const { ring, streak, month } = useMemo(() => {
    const now = Date.now();
    return { ring: weekRing(data.workouts, data.settings, now), streak: weekStreak(data.workouts, data.settings, now), month: monthProgress(data.workouts, monthKeyOf(now)) };
  }, [data.workouts, data.settings]);
  const headline = ring.closed ? (ring.times >= 1.1 ? `${ring.times.toFixed(1)}× your goal` : 'Weekly goal met') : `${ring.left} to go this week`;
  return (
    <Pressable onPress={() => nav.open({ name: 'medals' })} accessibilityRole="button" accessibilityLabel={`This week: ${ring.done} of ${ring.goal} workouts. Open medals`}>
      <Card style={{ padding: 16, flexDirection: 'row', alignItems: 'center', gap: 16 }}>
        <View style={{ alignItems: 'center', justifyContent: 'center' }}>
          <WeekRingView pct={ring.pct} size={76} stroke={9} />
          <Text style={{ position: 'absolute', color: C.text, fontSize: 17, fontWeight: '800' }}>
            {ring.done}/{ring.goal}
          </Text>
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={{ color: C.text, fontSize: 17, fontWeight: '700' }}>{headline}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Ionicons name="flame" size={15} color={streak.current ? C.orange : '#4A5260'} />
            <Text style={ui.rowSub}>{streak.current ? `${streak.current}-week streak` : streak.longest ? `Best streak: ${streak.longest} weeks` : 'Meet your goal to start a streak'}</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Ionicons name="ribbon" size={15} color={C.purple} />
            <Text style={ui.rowSub} numberOfLines={1}>
              {month.name}: {month.tier ? TIER_LABEL[month.tier] : 'no medal yet'}
              {month.nextTier ? ` · ${month.toGo} to ${TIER_LABEL[month.nextTier]}` : ''}
            </Text>
          </View>
        </View>
        <Ionicons name="chevron-forward" size={18} color={C.sub} />
      </Card>
    </Pressable>
  );
}
