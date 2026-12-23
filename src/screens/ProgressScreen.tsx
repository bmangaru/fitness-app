import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Nav } from '../../App';
import ExerciseSelect from '../components/ExerciseSelect';
import LineChart from '../components/LineChart';
import WeekCard from '../components/WeekCard';
import { Card, Chip, PageHeader, SectionLabel, Stat } from '../components/ui';
import { ago, bestFor, cardioPoints, clock, fmt, paceText, progressPoints } from '../logic';
import { isCardio } from '../library';
import { useData } from '../store';
import { C } from '../theme';

type Measure = 'best' | 'volume';

/**
 * Progress: "This week" at the top, then one card for your exercises, picked with one picker
 * grouped by muscle, with the big chart. All time and medals live on History.
 */
export default function ProgressScreen({ bottomInset, nav }: { bottomInset: number; nav: Nav }) {
  const { data } = useData();
  const [measure, setMeasure] = useState<Measure>('best');

  // Exercises you've logged, most recent first.
  const logged = useMemo(() => {
    const seen: string[] = [];
    for (const w of data.workouts) for (const e of w.exercises) if (!seen.includes(e.exerciseId)) seen.push(e.exerciseId);
    return seen.map((id) => data.exercises.find((e) => e.id === id)).filter((e): e is NonNullable<typeof e> => !!e);
  }, [data.workouts, data.exercises]);

  const [picked, setPicked] = useState<string | null>(null);
  const exercise = logged.find((e) => e.id === picked) ?? logged[0];

  // For the picker: how many sessions each exercise has, and when it was last done.
  const items = useMemo(
    () =>
      logged.map((e) => {
        const done = data.workouts.filter((w) => w.finishedAt != null && w.exercises.some((x) => x.exerciseId === e.id));
        const lastAt = done.length ? Math.max(...done.map((w) => w.startedAt)) : null;
        return { exercise: e, sessions: done.length, last: lastAt ? ago(lastAt) : 'not yet' };
      }),
    [logged, data.workouts],
  );

  const points = exercise ? progressPoints(data.workouts, exercise.id) : [];
  const { best, best1RM } = exercise ? bestFor(data.workouts, exercise.id) : { best: null, best1RM: 0 };
  const last = points[points.length - 1];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 8, paddingBottom: bottomInset + 24, gap: 16 }}>
        <PageHeader title="Progress" onSetup={() => nav.open({ name: 'setup' })} />

        <WeekCard />

        {!exercise ? (
          <Card style={{ padding: 20, gap: 8 }}>
            <Ionicons name="stats-chart-outline" size={28} color={C.blue} />
            <Text style={{ color: C.text, fontSize: 17, fontWeight: '700' }}>Your progress shows here</Text>
            <Text style={{ color: C.sub, fontSize: 14, lineHeight: 20 }}>After your first workout, each exercise gets a chart of your best set and volume over time.</Text>
          </Card>
        ) : (
          <View style={{ gap: 8 }}>
            <SectionLabel>Your exercises</SectionLabel>
            <Card style={{ padding: 14, gap: 14 }}>
              <ExerciseSelect items={items} selected={exercise.id} onSelect={setPicked} />

              {isCardio(exercise) ? (
                <CardioProgress exerciseId={exercise.id} />
              ) : (
                <>
                  <View style={{ flexDirection: 'row', gap: 12 }}>
                    <Stat value={best ? `${fmt(best.weight)} × ${best.reps}` : '—'} label="Best set" />
                    <Stat value={`${fmt(best1RM)} lb`} label="Est. 1RM" color={C.blue} />
                    <Stat value={last ? ago(last.at) : '—'} label="Last time" />
                  </View>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <Chip label="Est. 1RM" selected={measure === 'best'} onPress={() => setMeasure('best')} />
                    <Chip label="Volume" selected={measure === 'volume'} onPress={() => setMeasure('volume')} />
                  </View>
                  {points.length >= 2 ? (
                    <LineChart points={points.map((p) => ({ at: p.at, value: measure === 'best' ? p.best1RM : p.volume }))} color={measure === 'best' ? C.blue : C.green} />
                  ) : (
                    <View style={{ height: 120, borderRadius: 12, backgroundColor: '#20262F', alignItems: 'center', justifyContent: 'center', gap: 6, padding: 16 }}>
                      <Ionicons name="analytics-outline" size={22} color={C.sub} />
                      <Text style={{ color: C.sub, fontSize: 14, textAlign: 'center' }}>Your line starts after your next session.</Text>
                    </View>
                  )}
                  <Text style={{ color: C.sub, fontSize: 12.5, lineHeight: 17 }}>
                    {measure === 'best' ? 'Estimated one-rep max from your best set each workout.' : 'Total weight moved for this exercise each workout.'}
                  </Text>
                  <Pressable onPress={() => nav.open({ name: 'exerciseHistory', id: exercise.id })} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingVertical: 6 }}>
                    <Text style={{ color: C.blue, fontSize: 15, fontWeight: '600' }}>Every session and PR</Text>
                    <Ionicons name="chevron-forward" size={16} color={C.blue} />
                  </Pressable>
                </>
              )}
            </Card>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

type CardioMeasure = 'miles' | 'pace' | 'time';

/** A cardio exercise: distance, pace or time per workout, and your bests. */
function CardioProgress({ exerciseId }: { exerciseId: string }) {
  const { data } = useData();
  const [measure, setMeasure] = useState<CardioMeasure>('miles');
  const pts = cardioPoints(data.workouts, exerciseId);
  const hasMiles = pts.some((p) => p.miles > 0);
  const m: CardioMeasure = !hasMiles && measure !== 'time' ? 'time' : measure;
  const longest = Math.max(0, ...pts.map((p) => p.miles));
  const paces = pts.map((p) => p.pace).filter((p): p is number => p != null);
  const bestPace = paces.length ? Math.min(...paces) : null;
  const last = pts[pts.length - 1];
  const series = pts
    .map((p) => ({ at: p.at, value: m === 'miles' ? p.miles : m === 'pace' ? p.pace ?? 0 : p.seconds / 60 }))
    .filter((p) => p.value > 0);
  return (
    <>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Stat value={hasMiles ? `${fmt(longest)} mi` : '—'} label="Longest" color={C.green} />
        <Stat value={bestPace ? clock(Math.round(bestPace)) : '—'} label="Best pace /mi" />
        <Stat value={last ? ago(last.at) : '—'} label="Last time" />
      </View>
      <View style={{ gap: 14 }}>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {hasMiles ? <Chip label="Distance" selected={m === 'miles'} onPress={() => setMeasure('miles')} /> : null}
          {hasMiles ? <Chip label="Pace" selected={m === 'pace'} onPress={() => setMeasure('pace')} /> : null}
          <Chip label="Time" selected={m === 'time'} onPress={() => setMeasure('time')} />
        </View>
        {series.length ? (
          <LineChart
            points={series}
            color={C.green}
            unit={m === 'miles' ? 'mi' : m === 'pace' ? '/mi' : 'min'}
            format={m === 'pace' ? (n) => clock(Math.round(n)) : fmt}
          />
        ) : (
          <Text style={{ color: C.sub, fontSize: 14 }}>Nothing to chart yet.</Text>
        )}
        <Text style={{ color: C.sub, fontSize: 13, lineHeight: 18 }}>
          {m === 'miles' ? 'Miles each workout, all rounds together.' : m === 'pace' ? 'Your fastest round each workout. Lower is faster.' : 'Minutes each workout, all rounds together.'}
        </Text>
      </View>
      {last ? (
        <Text style={{ color: C.sub, fontSize: 13 }}>
          Last time {clock(last.seconds)}
          {last.miles ? ` · ${fmt(last.miles)} mi` : ''}
          {last.pace ? ` · ${paceText(last.pace)}` : ''}
        </Text>
      ) : null}
    </>
  );
}
