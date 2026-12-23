import React from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg';
import type { Nav } from '../../App';
import Face from '../components/Face';
import MuscleBadge from '../components/MuscleIcon';
import { TopBar } from '../components/ui';
import { exerciseHistory, historySummary } from '../history';
import { fmt } from '../logic';
import { setText } from '../plan';
import { LIGHT_SESSIONS } from '../plateau';
import { useData } from '../store';
import { C } from '../theme';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const short = (ms: number) => {
  const d = new Date(ms);
  return `${MONTHS[d.getMonth()]} ${d.getDate()}`;
};

/** One exercise over time: best set, change since you started, a trend line, and every session. */
export default function ExerciseHistoryScreen({ id, nav }: { id: string; nav: Nav }) {
  const { data } = useData();
  const { width } = useWindowDimensions();
  const ex = data.exercises.find((e) => e.id === id);
  const kind = ex?.kind ?? 'weights';
  const cardio = ex?.muscle === 'cardio';
  const sessions = exerciseHistory(data.workouts, id, kind);
  const sum = historySummary(sessions, kind);
  // A lighter week from the plateau coach: its sessions get a small amber "Light" tag.
  const coach = ex?.coach;
  const lightAt = new Set(coach?.choice === 'light' ? sessions.filter((x) => x.at >= coach.at).slice(-LIGHT_SESSIONS).map((x) => x.at) : []);

  // The chart: the top of each of the last 10 sessions, oldest on the left.
  const pts = sessions.slice(0, 10).reverse();
  const W = width - 40 - 28;
  const H = 130;
  const vals = pts.map((p) => (kind === 'assisted' ? -p.top : p.top));
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const pad = Math.max(1, (hi - lo) * 0.15);
  const y0 = lo - pad;
  const y1 = hi + pad;
  // Assisted: less help is better, so the line goes up as help comes off.
  const yOf = (v: number) => (kind === 'assisted' ? 12 + ((v - y0) / (y1 - y0)) * (H - 28) : H - 16 - ((v - y0) / (y1 - y0)) * (H - 28));
  const xOf = (i: number) => (pts.length === 1 ? W / 2 : 10 + (i * (W - 34)) / (pts.length - 1));
  const path = vals.map((v, i) => `${i ? 'L' : 'M'}${xOf(i).toFixed(1)} ${yOf(v).toFixed(1)}`).join(' ');
  const chartTitle = kind === 'bodyweight' ? 'Most reps in a set' : kind === 'assisted' ? 'Least help (lower is better)' : 'Heaviest set';

  const changeText = !sum
    ? ''
    : kind === 'bodyweight'
      ? `${sum.change >= 0 ? '+' : ''}${sum.change} reps`
      : kind === 'assisted'
        ? sum.change === 0
          ? 'Same help'
          : `${sum.change > 0 ? '−' : '+'}${fmt(Math.abs(sum.change))} lb help`
        : `${sum.change >= 0 ? '+' : '−'}${fmt(Math.abs(sum.change))} lb`;
  const better = sum ? sum.change > 0 : false;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <TopBar onBack={() => nav.back()} title={ex?.name ?? 'History'} />
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 4, paddingBottom: 40, gap: 14 }}>
        {!sum || cardio ? (
          <View style={{ alignItems: 'center', gap: 12, paddingVertical: 32 }}>
            {ex ? <MuscleBadge muscle={ex.muscle} size={48} /> : null}
            <Text style={{ color: C.sub, fontSize: 15, textAlign: 'center', lineHeight: 21 }}>
              {cardio ? 'Cardio history is in each saved workout.' : `No sessions of ${ex?.name ?? 'this exercise'} yet. Its history shows here after your first workout with it.`}
            </Text>
          </View>
        ) : (
          <>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={st.stat}>
                <Text style={st.statLabel}>BEST SET</Text>
                <Text style={st.statValue} numberOfLines={1} adjustsFontSizeToFit>
                  {setText(sum.best, kind)}
                </Text>
              </View>
              <View style={st.stat}>
                <Text style={st.statLabel} numberOfLines={1}>SINCE {short(sum.since).toUpperCase()}</Text>
                <Text style={[st.statValue, better && { color: '#4ADE80' }]} numberOfLines={1} adjustsFontSizeToFit>
                  {changeText}
                </Text>
              </View>
              <View style={st.stat}>
                <Text style={st.statLabel}>SESSIONS</Text>
                <Text style={st.statValue}>{sum.count}</Text>
              </View>
            </View>

            {pts.length > 1 ? (
              <View style={st.card}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
                  <Text style={{ color: C.text, fontSize: 15, fontWeight: '700' }}>{chartTitle}</Text>
                  <Text style={{ color: C.sub, fontSize: 12 }}>last {pts.length} sessions</Text>
                </View>
                <Svg width={W} height={H} accessibilityLabel={`${chartTitle}, from ${vals[0]} to ${vals[vals.length - 1]}`}>
                  {[lo, hi].map((v) => (
                    <React.Fragment key={v}>
                      <Line x1={6} x2={W - 26} y1={yOf(v)} y2={yOf(v)} stroke={C.line} />
                      <SvgText x={W - 2} y={yOf(v) + 4} fontSize={10} fill="#6B7482" textAnchor="end">
                        {fmt(v)}
                      </SvgText>
                    </React.Fragment>
                  ))}
                  <Path d={path} fill="none" stroke={C.blue} strokeWidth={2.5} strokeLinejoin="round" />
                  {vals.map((v, i) => (
                    <Circle key={i} cx={xOf(i)} cy={yOf(v)} r={i === vals.length - 1 ? 4 : 3} fill={i === vals.length - 1 ? '#FFFFFF' : C.blue} />
                  ))}
                </Svg>
              </View>
            ) : null}

            <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 4 }}>
              <Text style={st.label}>SESSIONS</Text>
              <Text style={{ color: '#6B7482', fontSize: 12 }}>face = how it felt</Text>
            </View>
            <View style={[st.card, { paddingVertical: 0 }]}>
              {sessions.map((s, i) => (
                <View key={s.workoutId} style={[st.row, i < sessions.length - 1 && st.divider]}>
                  <Text style={{ width: 60, color: C.sub, fontSize: 14 }}>{short(s.at)}</Text>
                  <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <Text style={{ color: C.text, fontSize: 15, fontWeight: '600' }}>{sessionText(s.sets, kind)}</Text>
                    {s.pr ? <Text style={st.pr}>PR</Text> : null}
                    {s.offDay ? <Text style={{ color: C.purple, fontSize: 12 }}>☾</Text> : null}
                    {lightAt.has(s.at) ? <Text style={st.light}>Light</Text> : null}
                  </View>
                  {s.feel ? <Face id={s.feel} size={22} /> : <View style={{ width: 22 }} />}
                </View>
              ))}
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

/** "110 × 12, 12, 11", "15, 14, 13 reps" or "35 help × 6, 6". */
function sessionText(sets: { weight: number; reps: number }[], kind: string) {
  const reps = sets.map((s) => s.reps).join(', ');
  if (kind === 'bodyweight') return `${reps} reps`;
  const w = Math.max(...sets.map((s) => s.weight));
  const sameW = sets.every((s) => s.weight === w);
  if (kind === 'assisted' || w < 0) return sameW ? `${fmt(-w)} help × ${reps}` : sets.map((s) => `${fmt(-s.weight)}×${s.reps}`).join(', ');
  return sameW ? `${fmt(w)} × ${reps}` : sets.map((s) => `${fmt(s.weight)}×${s.reps}`).join(', ');
}

const st = StyleSheet.create({
  stat: { flex: 1, backgroundColor: C.card, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 12, gap: 2 },
  statLabel: { color: C.sub, fontSize: 11, fontWeight: '700', letterSpacing: 0.4 },
  statValue: { color: C.text, fontSize: 18, fontWeight: '800' },
  card: { backgroundColor: C.card, borderRadius: 16, padding: 14, gap: 8 },
  label: { color: C.sub, fontSize: 12, fontWeight: '700', letterSpacing: 0.6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11 },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  light: { color: '#F2C14E', backgroundColor: '#332B14', fontSize: 11, fontWeight: '800', paddingHorizontal: 6, paddingVertical: 1, borderRadius: 6, overflow: 'hidden' },
  pr: { color: '#0E1116', backgroundColor: '#FFD34D', fontSize: 11, fontWeight: '800', paddingHorizontal: 6, paddingVertical: 1, borderRadius: 6, overflow: 'hidden' },
});
