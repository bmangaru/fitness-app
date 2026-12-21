import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Nav } from '../../App';
import { Card, Divider, PageHeader, SectionLabel, s as ui } from '../components/ui';
import { byMonth, duration, fmt, workoutStats } from '../logic';
import { useData } from '../store';
import { C } from '../theme';

const DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

export default function HistoryScreen({ bottomInset, nav }: { bottomInset: number; nav: Nav }) {
  const { data } = useData();
  const months = byMonth(data.workouts);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 8, paddingBottom: bottomInset + 24, gap: 16 }}>
        <PageHeader title="History" onSetup={() => nav.open({ name: 'setup' })} />

        {!months.length ? (
          <Card style={{ padding: 20, gap: 8 }}>
            <Ionicons name="calendar-outline" size={28} color={C.blue} />
            <Text style={{ color: C.text, fontSize: 17, fontWeight: '700' }}>No workouts yet</Text>
            <Text style={{ color: C.sub, fontSize: 14, lineHeight: 20 }}>Finished workouts show up here, newest first, with your notes.</Text>
          </Card>
        ) : null}

        {months.map((m) => (
          <View key={m.title} style={{ gap: 8 }}>
            <SectionLabel>
              {m.title} · {m.items.length} workout{m.items.length > 1 ? 's' : ''}
            </SectionLabel>
            <Card>
              {m.items.map((w, i) => {
                const st = workoutStats(w);
                const d = new Date(w.startedAt);
                return (
                  <View key={w.id}>
                    {i > 0 ? <Divider /> : null}
                    <Pressable accessibilityRole="button" onPress={() => nav.open({ name: 'workout', id: w.id })} style={[ui.row, { alignItems: 'flex-start', paddingVertical: 14 }]}>
                      <View style={{ width: 44, alignItems: 'center' }}>
                        <Text style={{ color: C.sub, fontSize: 11, fontWeight: '700' }}>{DAYS[d.getDay()]}</Text>
                        <Text style={{ color: C.text, fontSize: 22, fontWeight: '700' }}>{d.getDate()}</Text>
                      </View>
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={[ui.rowText, { fontWeight: '700' }]}>{w.name}</Text>
                        <Text style={ui.rowSub}>
                          {duration(st.seconds)} · {st.sets} sets · {fmt(st.volume)} lb
                        </Text>
                        {w.note ? (
                          <Text style={[ui.rowSub, { color: C.faint, fontStyle: 'italic' }]} numberOfLines={1}>
                            "{w.note}"
                          </Text>
                        ) : null}
                      </View>
                      <Ionicons name="chevron-forward" size={18} color={C.sub} style={{ marginTop: 12 }} />
                    </Pressable>
                  </View>
                );
              })}
            </Card>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}
