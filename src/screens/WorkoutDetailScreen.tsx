import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Nav } from '../../App';
import { Button, Card, SectionLabel, Stat, TopBar } from '../components/ui';
import { clock, dayLabel, duration, est1RM, fmt, paceOf, setVolume, workoutStats } from '../logic';
import { isCardio, levelLabel } from '../library';
import { workoutPRs } from '../progress';
import { useData } from '../store';
import MuscleBadge from '../components/MuscleIcon';
import { C } from '../theme';

export default function WorkoutDetailScreen({ id, nav }: { id: string; nav: Nav }) {
  const { data, update } = useData();
  const w = data.workouts.find((x) => x.id === id);

  if (!w) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
        <TopBar onBack={() => nav.back()} title="Workout" />
      </SafeAreaView>
    );
  }
  const stats = workoutStats(w);
  const prs = workoutPRs(w, data.workouts);
  const time = new Date(w.startedAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

  const editNote = () =>
    Alert.prompt('Workout note', 'How did it go?', (t) => update((d) => ({ ...d, workouts: d.workouts.map((x) => (x.id === id ? { ...x, note: t.trim() } : x)) })), 'plain-text', w.note);

  const rename = () =>
    Alert.prompt('Workout name', undefined, (t) => t.trim() && update((d) => ({ ...d, workouts: d.workouts.map((x) => (x.id === id ? { ...x, name: t.trim() } : x)) })), 'plain-text', w.name);

  const remove = () =>
    Alert.alert('Delete this workout?', `${w.name} on ${dayLabel(w.startedAt)} will be removed. This can't be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          nav.back();
          update((d) => ({ ...d, workouts: d.workouts.filter((x) => x.id !== id) }));
        },
      },
    ]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <TopBar onBack={() => nav.back()} />
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 0, paddingBottom: 40, gap: 16 }}>
        <Pressable onPress={rename} accessibilityRole="button" accessibilityLabel="Rename workout">
          <Text style={{ color: C.text, fontSize: 30, fontWeight: '700' }}>{w.name}</Text>
          <Text style={{ color: C.sub, fontSize: 14 }}>
            {dayLabel(w.startedAt)}{w.manual ? ' · added afterwards' : ` · ${time}`}
          </Text>
        </Pressable>

        <Card style={{ padding: 18, flexDirection: 'row', gap: 12 }}>
          <Stat value={duration(stats.seconds)} label="Time" />
          <Stat value={String(stats.sets)} label="Sets" />
          <Stat value={`${fmt(stats.volume)} lb`} label="Volume" color={C.green} />
        </Card>

        <Pressable onPress={editNote} accessibilityRole="button" accessibilityLabel="Edit note">
          <Card style={{ padding: 16, gap: 4 }}>
            <Text style={{ color: C.sub, fontSize: 12, fontWeight: '700', letterSpacing: 0.6 }}>NOTE</Text>
            <Text style={{ color: w.note ? C.text : '#6B7482', fontSize: 15, lineHeight: 21 }}>{w.note || 'Add a note about this workout'}</Text>
          </Card>
        </Pressable>

        {w.exercises.map((we, i) => {
          const ex = data.exercises.find((e) => e.id === we.exerciseId);
          return (
            <Card key={we.exerciseId + i} style={{ padding: 14, gap: 6 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 4 }}>
                <MuscleBadge muscle={ex?.muscle ?? 'other'} />
                <Text style={{ color: C.text, fontSize: 17, fontWeight: '700', flex: 1 }}>{ex?.name ?? 'Deleted exercise'}</Text>
                {prs.some((p) => p.exerciseId === we.exerciseId) ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <Ionicons name="trophy" size={14} color="#E0AE45" />
                    <Text style={{ color: '#E0AE45', fontSize: 12, fontWeight: '800' }}>PR</Text>
                  </View>
                ) : null}
              </View>
              {isCardio(ex) ? (
                <>
                  <View style={{ flexDirection: 'row' }}>
                    {['ROUND', 'TIME', 'MILES', 'PACE', levelLabel(ex?.equipment).toUpperCase(), 'CAL'].map((h, k) => (
                      <Text key={h} style={{ flex: k === 0 ? 0.8 : k === 3 ? 1.3 : 1, color: C.sub, fontSize: 11, fontWeight: '700', letterSpacing: 0.4, textAlign: k === 0 ? 'left' : 'right' }}>
                        {h}
                      </Text>
                    ))}
                  </View>
                  {we.sets.map((s, si) => (
                    <View key={si} style={{ flexDirection: 'row', paddingVertical: 4 }}>
                      <Text style={{ flex: 0.8, color: C.text, fontWeight: '700' }}>{si + 1}</Text>
                      <Text style={{ flex: 1, color: C.text, textAlign: 'right' }}>{clock(s.seconds ?? 0)}</Text>
                      <Text style={{ flex: 1, color: C.text, textAlign: 'right' }}>{s.miles ? fmt(s.miles) : '—'}</Text>
                      <Text style={{ flex: 1.3, color: C.sub, textAlign: 'right' }}>{paceOf(s) ? clock(Math.round(paceOf(s) as number)) : '—'}</Text>
                      <Text style={{ flex: 1, color: C.sub, textAlign: 'right' }}>{s.level ? fmt(s.level) : '—'}</Text>
                      <Text style={{ flex: 1, color: C.sub, textAlign: 'right' }}>{s.calories ? Math.round(s.calories) : '—'}</Text>
                    </View>
                  ))}
                </>
              ) : (
              <>
              <View style={{ flexDirection: 'row' }}>
                {['SET', 'LBS', 'REPS', 'VOL', '1RM'].map((h, k) => (
                  <Text key={h} style={{ flex: k === 0 ? 0.6 : 1, color: C.sub, fontSize: 12, fontWeight: '700', letterSpacing: 0.6, textAlign: k === 0 ? 'left' : 'right' }}>
                    {h}
                  </Text>
                ))}
              </View>
              {we.sets.map((s, si) => (
                <View key={si} style={{ flexDirection: 'row', paddingVertical: 4 }}>
                  <Text style={{ flex: 0.6, color: C.text, fontWeight: '700' }}>{si + 1}</Text>
                  <Text style={{ flex: 1, color: C.text, textAlign: 'right' }}>{fmt(s.weight)}</Text>
                  <Text style={{ flex: 1, color: C.text, textAlign: 'right' }}>{s.reps}</Text>
                  <Text style={{ flex: 1, color: C.sub, textAlign: 'right' }}>{fmt(setVolume(s))}</Text>
                  <Text style={{ flex: 1, color: C.sub, textAlign: 'right' }}>{fmt(est1RM(s))}</Text>
                </View>
              ))}
              </>
              )}
            </Card>
          );
        })}

        <View style={{ gap: 8, marginTop: 8 }}>
          <SectionLabel>Tap the name or note to edit</SectionLabel>
          <Button label="Delete workout" kind="danger" onPress={remove} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
