import React, { useMemo } from 'react';
import { Text, View } from 'react-native';
import { GROUP_MUSCLES, MUSCLES } from '../library';
import { weekSets, WEEK_SETS_RANGE } from '../progress';
import { useData } from '../store';
import { C, GROUPS } from '../theme';
import type { Muscle } from '../types';
import { Card } from './ui';

const SHOWN: Muscle[] = GROUP_MUSCLES.filter((g) => g.group !== 'cardio' && g.group !== 'other').flatMap((g) => g.muscles);
const SCALE = 20;

/** Sets per muscle this week, with the 10–20 range shaded, and a nudge or two. */
export default function WeekSets() {
  const { data } = useData();
  const r = useMemo(() => weekSets(data.workouts, data.exercises), [data.workouts, data.exercises]);
  if (!data.workouts.some((w) => w.finishedAt != null)) return null;
  return (
    <Card style={{ padding: 14, gap: 9 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <Text style={{ color: C.text, fontSize: 17, fontWeight: '700' }}>Sets this week</Text>
        <Text style={{ color: C.sub, fontSize: 12 }}>{r.total} set{r.total === 1 ? '' : 's'}</Text>
      </View>
      {SHOWN.map((m) => {
        const n = r.byMuscle[m] ?? 0;
        const color = GROUPS[MUSCLES[m].group].color;
        return (
          <View key={m} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }} accessible accessibilityLabel={`${MUSCLES[m].label}: ${n} sets`}>
            <Text style={{ width: 84, color: C.text, fontSize: 14 }}>{MUSCLES[m].label}</Text>
            <View style={{ flex: 1, height: 12, borderRadius: 6, backgroundColor: '#13171D', overflow: 'hidden' }}>
              <View style={{ position: 'absolute', left: `${(WEEK_SETS_RANGE.low / SCALE) * 100}%`, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(74,222,128,0.10)' }} />
              {n ? <View style={{ width: `${(Math.min(n, SCALE) / SCALE) * 100}%`, height: 12, borderRadius: 6, backgroundColor: color }} /> : null}
            </View>
            <Text style={{ width: 24, textAlign: 'right', color: n ? C.text : '#6B7482', fontSize: 14, fontWeight: '800' }}>{n}</Text>
          </View>
        );
      })}
      <Text style={{ color: '#6B7482', fontSize: 12, lineHeight: 17 }}>Shaded: 10–20 sets a week per muscle, the range most studies find best for growth.</Text>
      {r.nudges.map((x) => (
        <View key={x.text} style={{ borderRadius: 10, padding: 10, backgroundColor: x.tone === 'red' ? '#3A1E1B' : '#3A2A17' }}>
          <Text style={{ color: x.tone === 'red' ? '#FFD8D2' : '#FFE2BF', fontSize: 13, lineHeight: 18 }}>{x.text}</Text>
        </View>
      ))}
    </Card>
  );
}
