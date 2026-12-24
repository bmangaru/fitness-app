import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import Sheet from '../components/Sheet';
import Animated from 'react-native-reanimated';
import { listEnter, listExit, listLayout } from '../motion';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Nav } from '../../App';
import { isMusicAvailable } from '../../modules/suite-music';
import { ride } from '../../modules/lift-ride';
import { MiniPlayer } from '../components/NowPlaying';
import { Button, Card, Divider, PageHeader, SectionLabel, s as ui } from '../components/ui';
import { useNow } from '../hooks';
import { firstSets } from '../plan';
import { ago, cardioText, clock, counts, fmt, paceOf, paceText, previousFor, startWorkout } from '../logic';
import { isCardio, levelLabel } from '../library';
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
  const [preview, setPreview] = useState<string | null>(null);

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
    update((d) => ({ ...d, active: startWorkout(d, name, routineId, exerciseIds, Date.now(), (id) => firstSets(d, id)), rest: null }));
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

        <RideGoing nav={nav} />

        {/* Start a workout: a square for each routine, then Cardio. Tap to see what's in it; ▶ starts right away. */}
        <View style={{ gap: 8 }}>
          <SectionLabel>Start a workout</SectionLabel>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {data.routines.map((r) => {
              const first = data.exercises.find((e) => e.id === r.exerciseIds[0]);
              const last = lastRoutineDate(r);
              const n = r.exerciseIds.filter((id) => exName(id)).length;
              return (
                <Animated.View entering={listEnter} exiting={listExit} layout={listLayout} key={r.id} style={{ width: '48.4%' }}>
                  <Square
                    badge={<MuscleBadge muscle={first?.muscle ?? 'other'} size={44} />}
                    title={r.name}
                    sub={`${n} exercise${n === 1 ? '' : 's'}${last ? ` · ${ago(last)}` : ''}`}
                    onOpen={() => setPreview(r.id)}
                    onPlay={() => start(r.name, r.id, r.exerciseIds.filter((id) => exName(id)))}
                    playLabel={`Start ${r.name}`}
                  />
                </Animated.View>
              );
            })}
            <View style={{ width: '48.4%' }}>
              <Square
                badge={
                  <View style={{ width: 44, height: 44, borderRadius: 13, backgroundColor: C.greenDeep, alignItems: 'center', justifyContent: 'center' }}>
                    <Ionicons name="heart-outline" size={24} color="#4ADE80" />
                  </View>
                }
                title="Cardio"
                sub={(() => {
                  const last = data.workouts.find((w) => w.outdoor);
                  return last?.outdoor ? `${last.outdoor.kind === 'walk' ? 'Walk' : 'Ride'} · ${fmt(last.outdoor.miles)} mi` : 'Ride, walk or a machine';
                })()}
                onOpen={() => nav.open({ name: 'cardio' })}
              />
            </View>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => nav.open({ name: 'routine', id: null })}
            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, padding: 12, borderRadius: 14, borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#3A424E' }}
          >
            <Ionicons name="add" size={18} color={C.sub} />
            <Text style={{ color: C.sub, fontSize: 14, fontWeight: '600' }}>New routine</Text>
          </Pressable>
        </View>

        {isMusicAvailable ? (
          <View style={{ gap: 8 }}>
            <SectionLabel>Music</SectionLabel>
            <MiniPlayer state={music.state} playlist={playlist} onControl={music.control} onStart={() => music.play(playlist)} onOpen={() => nav.open({ name: 'music' })} />
          </View>
        ) : null}

        <RecentLine nav={nav} />
      </ScrollView>
      <RoutinePreview
        routine={data.routines.find((r) => r.id === preview) ?? null}
        onClose={() => setPreview(null)}
        onStart={(r) => {
          setPreview(null);
          start(r.name, r.id, r.exerciseIds.filter((id) => exName(id)));
        }}
        onEdit={(r) => {
          setPreview(null);
          nav.open({ name: 'routine', id: r.id });
        }}
      />
    </SafeAreaView>
  );
}

/** One square on the Workout tab: icon, name, one line under it, and an optional ▶ in the corner. */
function Square({ badge, title, sub, onOpen, onPlay, playLabel }: { badge: React.ReactNode; title: string; sub: string; onOpen: () => void; onPlay?: () => void; playLabel?: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${sub}`}
      onPress={() => {
        haptic.tap();
        onOpen();
      }}
      style={({ pressed }) => ({ minHeight: 116, gap: 10, justifyContent: 'space-between', padding: 14, borderRadius: 18, backgroundColor: pressed ? '#20262F' : C.card })}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        {badge}
        {onPlay ? (
          <Pressable onPress={onPlay} hitSlop={10} accessibilityRole="button" accessibilityLabel={playLabel} style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: C.line, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="play" size={15} color={C.text} />
          </Pressable>
        ) : (
          <Ionicons name="chevron-forward" size={18} color={C.sub} />
        )}
      </View>
      <View>
        <Text style={{ color: C.text, fontSize: 19, fontWeight: '800' }} numberOfLines={1} adjustsFontSizeToFit>
          {title}
        </Text>
        <Text style={{ color: C.sub, fontSize: 12, lineHeight: 16 }} numberOfLines={2}>
          {sub}
        </Text>
      </View>
    </Pressable>
  );
}

/** A ride or walk still going (you left the screen): tap to go back to it. */
function RideGoing({ nav }: { nav: Nav }) {
  useNow(2000, true);
  const s = ride.state();
  if (!s?.running) return null;
  return (
    <Pressable onPress={() => nav.open({ name: 'ride', kind: s.kind })} accessibilityRole="button">
      <Card style={{ padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderColor: C.greenDeep }}>
        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: s.paused ? C.orange : C.green }} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: C.text, fontSize: 17, fontWeight: '700' }}>{s.kind === 'walk' ? 'Walk' : 'Ride'} in progress</Text>
          <Text style={ui.rowSub}>
            {fmt(s.distanceM / 1609.344)} mi · {clock(s.movingSec)} moving{s.paused ? ' · paused' : ''}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={C.sub} />
      </Card>
    </Pressable>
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

/**
 * Tapping a routine shows what's in it before you start: each exercise with last time,
 * when you last did the routine, Start workout and Edit routine.
 */
function RoutinePreview({ routine: open, onClose, onStart, onEdit }: { routine: Routine | null; onClose: () => void; onStart: (r: Routine) => void; onEdit: (r: Routine) => void }) {
  const { data } = useData();
  // Keep showing the routine while the sheet slides away after it's closed.
  const kept = useRef<Routine | null>(open);
  if (open) kept.current = open;
  const routine = kept.current;
  const last = routine ? data.workouts.find((w) => w.routineId === routine.id) : undefined;
  return (
    <Sheet visible={!!open} onClose={onClose}>
      {routine ? (
        <SafeAreaView edges={['bottom']}>
          <View style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: 6, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: C.text, fontSize: 22, fontWeight: '800' }}>{routine.name}</Text>
              <Text style={{ color: C.sub, fontSize: 13 }}>
                {routine.exerciseIds.length} exercise{routine.exerciseIds.length === 1 ? '' : 's'} · {last ? `last done ${ago(last.startedAt).toLowerCase()}` : 'not done yet'}
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close">
              <Ionicons name="close" size={24} color={C.sub} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 8 }}>
            {routine.exerciseIds.map((id, i) => {
              const ex = data.exercises.find((e) => e.id === id);
              if (!ex) return null;
              const prev = previousFor(data.workouts, id).filter(counts);
              let lastText = 'First time';
              if (prev.length && isCardio(ex)) {
                const top = prev[0];
                const p = paceOf(top);
                lastText = `${cardioText(top, levelLabel(ex.equipment).toLowerCase())}${p ? ` · ${paceText(p)}` : ''}`;
              } else if (prev.length) {
                lastText = prev.map((s) => `${fmt(s.weight)}×${s.reps}`).join('  ·  ');
              }
              return (
                <View key={id}>
                  {i > 0 ? <Divider /> : null}
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 }}>
                    <MuscleBadge muscle={ex.muscle} size={34} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={{ color: C.text, fontSize: 16, fontWeight: '600' }}>{ex.name}</Text>
                      <Text style={{ color: C.sub, fontSize: 13 }} numberOfLines={1}>
                        {prev.length ? `Last time: ${lastText}` : lastText}
                      </Text>
                    </View>
                  </View>
                </View>
              );
            })}
            {!routine.exerciseIds.length ? <Text style={{ color: C.sub, paddingVertical: 12 }}>No exercises yet. Edit the routine to add some.</Text> : null}
          </ScrollView>
          <View style={{ padding: 20, paddingTop: 8, gap: 10 }}>
            <Button label="Start workout" onPress={() => onStart(routine)} />
            <Button label="Edit routine" kind="secondary" onPress={() => onEdit(routine)} />
          </View>
        </SafeAreaView>
      ) : null}
    </Sheet>
  );
}
