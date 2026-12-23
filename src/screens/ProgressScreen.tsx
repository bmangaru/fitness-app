import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Nav } from '../../App';
import Dropdown from '../components/Dropdown';
import LineChart from '../components/LineChart';
import MuscleBadge from '../components/MuscleIcon';
import WeekCard from '../components/WeekCard';
import { Card, Chip, PageHeader, SectionLabel, Stat } from '../components/ui';
import { ago, bestFor, cardioPoints, clock, fmt, paceText, progressPoints } from '../logic';
import { isCardio, MUSCLE_ORDER, MUSCLES } from '../library';
import { useData } from '../store';
import { C } from '../theme';
import type { Muscle } from '../types';

type Measure = 'best' | 'volume';

/**
 * Progress: "This week" at the top, then one card for your exercises, picked with two dropdowns
 * (muscle, then exercise), with the big chart. All time and medals live on History.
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

  const [muscle, setMuscle] = useState<'all' | Muscle>('all');
  const [picked, setPicked] = useState<string | null>(null);
  const inMuscle = logged.filter((e) => muscle === 'all' || e.muscle === muscle);
  const exercise = inMuscle.find((e) => e.id === picked) ?? inMuscle[0] ?? logged[0];

  const points = exercise ? progressPoints(data.workouts, exercise.id) : [];
  const { best, best1RM } = exercise ? bestFor(data.workouts, exercise.id) : { best: null, best1RM: 0 };
  const last = points[points.length - 1];
  const countOf = (m: Muscle) => logged.filter((e) => e.muscle === m).length;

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
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Dropdown
                  label="Muscle"
                  value={muscle === 'all' ? 'All muscles' : MUSCLES[muscle].label}
                  selected={muscle}
                  onSelect={(k) => {
                    setMuscle(k as 'all' | Muscle);
                    setPicked(null);
                  }}
                  options={[
                    { key: 'all', label: 'All muscles', sub: `${logged.length} exercise${logged.length === 1 ? '' : 's'}` },
                    ...MUSCLE_ORDER.filter((m) => countOf(m) > 0).map((m) => ({ key: m, label: MUSCLES[m].label, sub: `${countOf(m)} exercise${countOf(m) === 1 ? '' : 's'}`, icon: <MuscleBadge muscle={m} size={26} /> })),
                  ]}
                />
                <Dropdown
                  label="Exercise"
                  flex={1.3}
                  value={exercise.name}
                  selected={exercise.id}
                  onSelect={setPicked}
                  options={inMuscle.map((e) => ({ key: e.id, label: e.name, icon: <MuscleBadge muscle={e.muscle} size={26} /> }))}
                />
              </View>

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
                  <LineChart points={points.map((p) => ({ at: p.at, value: measure === 'best' ? p.best1RM : p.volume }))} color={measure === 'best' ? C.blue : C.green} />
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
