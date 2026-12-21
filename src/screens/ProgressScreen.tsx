import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Nav } from '../../App';
import LineChart from '../components/LineChart';
import { Card, Chip, PageHeader, SectionLabel, Stat } from '../components/ui';
import { ago, bestFor, fmt, progressPoints } from '../logic';
import { weekReview } from '../progress';
import { useData } from '../store';
import { C } from '../theme';

type Measure = 'best' | 'volume';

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

  const points = exercise ? progressPoints(data.workouts, exercise.id) : [];
  const { best, best1RM } = exercise ? bestFor(data.workouts, exercise.id) : { best: null, best1RM: 0 };
  const last = points[points.length - 1];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 8, paddingBottom: bottomInset + 24, gap: 16 }}>
        <PageHeader title="Progress" onSetup={() => nav.open({ name: 'setup' })} />

        <WeekInReview />

        <Pressable onPress={() => nav.open({ name: 'medals' })} accessibilityRole="button">
          <Card style={{ padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Ionicons name="ribbon" size={22} color={C.purple} />
            <Text style={{ flex: 1, color: C.text, fontSize: 16, fontWeight: '600' }}>Medals</Text>
            <Ionicons name="chevron-forward" size={18} color={C.sub} />
          </Card>
        </Pressable>

        {!exercise ? (
          <Card style={{ padding: 20, gap: 8 }}>
            <Ionicons name="stats-chart-outline" size={28} color={C.blue} />
            <Text style={{ color: C.text, fontSize: 17, fontWeight: '700' }}>Your progress shows here</Text>
            <Text style={{ color: C.sub, fontSize: 14, lineHeight: 20 }}>After your first workout, each exercise gets a chart of your best set and volume over time.</Text>
          </Card>
        ) : (
          <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {logged.map((e) => (
                <Chip key={e.id} label={e.name} selected={e.id === exercise.id} onPress={() => setPicked(e.id)} />
              ))}
            </ScrollView>

            <Card style={{ padding: 18, flexDirection: 'row', gap: 12 }}>
              <Stat value={best ? `${fmt(best.weight)} × ${best.reps}` : '—'} label="Best set" />
              <Stat value={`${fmt(best1RM)} lb`} label="Est. 1RM" color={C.blue} />
              <Stat value={last ? ago(last.at) : '—'} label="Last time" />
            </Card>

            <Card style={{ padding: 16, gap: 14 }}>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Chip label="Est. 1RM" selected={measure === 'best'} onPress={() => setMeasure('best')} />
                <Chip label="Volume" selected={measure === 'volume'} onPress={() => setMeasure('volume')} />
              </View>
              <LineChart
                points={points.map((p) => ({ at: p.at, value: measure === 'best' ? p.best1RM : p.volume }))}
                color={measure === 'best' ? C.blue : C.green}
              />
              <Text style={{ color: C.sub, fontSize: 13, lineHeight: 18 }}>
                {measure === 'best'
                  ? 'Estimated one-rep max from your best set each workout: weight × (1 + reps ÷ 30).'
                  : 'Total weight moved for this exercise each workout: weight × reps, all sets.'}
              </Text>
            </Card>

            {last ? (
              <View style={{ gap: 8 }}>
                <SectionLabel>Last time</SectionLabel>
                <Card style={{ padding: 16 }}>
                  <Text style={{ color: C.text, fontSize: 15 }}>
                    Best set {fmt(last.top.weight)} lb × {last.top.reps} · {fmt(last.volume)} lb total
                  </Text>
                </Card>
              </View>
            ) : null}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

/** This week against last week, gently worded on a lighter week. */
function WeekInReview() {
  const { data } = useData();
  const exName = (id: string) => data.exercises.find((e) => e.id === id)?.name ?? 'Exercise';
  const r = useMemo(() => weekReview(data.workouts), [data.workouts]);
  if (!r.thisWeek.workouts && !r.lastWeek.workouts) return null;
  const { kind, pct } = r.change;
  const color = kind === 'up' ? C.green : kind === 'down' ? C.orange : C.sub;
  const line =
    kind === 'up' ? `▲ ${pct}% more weight than last week` : kind === 'down' ? (r.thisWeek.workouts ? `▼ ${pct}%: a lighter week than the last, that’s allowed` : 'No workouts yet this week, that’s allowed') : kind === 'same' ? 'Same volume as last week' : 'Your first week of tracking';
  const top = r.thisWeek.top;
  return (
    <View style={{ gap: 8 }}>
      <SectionLabel>This week</SectionLabel>
      <Card style={{ padding: 16, gap: 12 }}>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Stat value={String(r.thisWeek.workouts)} label="Workouts" />
          <Stat value={`${fmt(r.thisWeek.volume)} lb`} label="Volume" color={C.green} />
          <Stat value={String(r.lastWeek.workouts)} label="Last week" color={C.sub} />
        </View>
        <Text style={{ color, fontSize: 14, fontWeight: '600' }}>{line}</Text>
        {top ? (
          <Text style={{ color: C.sub, fontSize: 13 }}>
            Best lift: {exName(top.exerciseId)}, {fmt(top.set.weight)} lb × {top.set.reps}
          </Text>
        ) : null}
      </Card>
    </View>
  );
}
