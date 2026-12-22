import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { dayLabel, duration, fmt, workoutStats } from '../logic';
import { deletionImpact, TakenBack } from '../progress';
import { useData } from '../store';
import { C } from '../theme';
import Sheet from './Sheet';

const LOOK: Record<TakenBack['kind'], { icon: React.ComponentProps<typeof Ionicons>['name']; color: string; bg: string }> = {
  medal: { icon: 'ribbon-outline', color: '#E0AE45', bg: '#3A2F14' },
  month: { icon: 'calendar-outline', color: '#9FD3FF', bg: '#16283A' },
  week: { icon: 'ellipse-outline', color: C.blue, bg: C.blueDeep },
  streak: { icon: 'flame-outline', color: C.orange, bg: C.orangeDeep },
  record: { icon: 'trophy-outline', color: '#E0AE45', bg: '#3A2F14' },
};

/**
 * Before a workout is deleted: what it is, and everything deleting it would take back
 * (medal tiers, the month's medal, this week's ring, the streak, records), like Pen Parentis.
 */
export default function DeleteWorkoutSheet({ id, onCancel, onDelete }: { id: string | null; onCancel: () => void; onDelete: () => void }) {
  const { data } = useData();
  // Keep the last workout on screen while the sheet slides away.
  const kept = useRef<string | null>(id);
  if (id) kept.current = id;
  const w = data.workouts.find((x) => x.id === kept.current);
  const nameOf = (eid: string) => data.exercises.find((e) => e.id === eid)?.name ?? 'Exercise';
  const impact = useMemo(() => (kept.current ? deletionImpact(data.workouts, data.settings, kept.current, nameOf) : { lines: [] }), [kept.current, data.workouts]); // eslint-disable-line react-hooks/exhaustive-deps
  const stats = w ? workoutStats(w) : null;

  return (
    <Sheet visible={!!id} onClose={onCancel}>
      {w && stats ? (
        <SafeAreaView edges={['bottom']} style={{ paddingHorizontal: 18, paddingTop: 12, paddingBottom: 8, gap: 14 }}>
          <View style={{ gap: 4 }}>
            <Text style={{ color: C.text, fontSize: 22, fontWeight: '800' }}>Delete this workout?</Text>
            <Text style={{ color: C.sub, fontSize: 14 }}>
              {w.name} · {dayLabel(w.startedAt)} · {stats.sets} set{stats.sets === 1 ? '' : 's'}
              {stats.volume ? ` · ${fmt(stats.volume)} lb` : ''} · {duration(stats.seconds)}
            </Text>
          </View>

          {impact.lines.length ? (
            <View>
              <Text style={st.label}>THIS ALSO TAKES BACK</Text>
              {impact.lines.map((l, i) => (
                <View key={i} style={[st.row, i > 0 && st.divider]}>
                  <View style={[st.tile, { backgroundColor: LOOK[l.kind].bg }]}>
                    <Ionicons name={LOOK[l.kind].icon} size={16} color={LOOK[l.kind].color} />
                  </View>
                  <Text style={{ flex: 1, color: C.text, fontSize: 15 }} numberOfLines={2}>
                    {l.title}
                  </Text>
                  <Text style={{ color: '#FF8A80', fontSize: 14, fontWeight: '600' }}>{l.change}</Text>
                </View>
              ))}
              <Text style={st.note}>You can earn them back with your next workouts. This can’t be undone.</Text>
            </View>
          ) : (
            <Text style={st.note}>No medals or records change. This can’t be undone.</Text>
          )}

          <View style={{ gap: 10 }}>
            <Pressable onPress={onDelete} style={({ pressed }) => [st.delete, pressed && { opacity: 0.8 }]} accessibilityRole="button">
              <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '700' }}>Delete workout</Text>
            </Pressable>
            <Pressable onPress={onCancel} style={({ pressed }) => [st.cancel, pressed && { opacity: 0.8 }]} accessibilityRole="button">
              <Text style={{ color: C.text, fontSize: 16, fontWeight: '600' }}>Cancel</Text>
            </Pressable>
          </View>
        </SafeAreaView>
      ) : null}
    </Sheet>
  );
}

const st = StyleSheet.create({
  label: { color: C.sub, fontSize: 12, fontWeight: '700', letterSpacing: 0.6, marginBottom: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#2A313B' },
  tile: { width: 30, height: 30, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  note: { color: '#6B7482', fontSize: 13, lineHeight: 18, marginTop: 6 },
  delete: { height: 50, borderRadius: 14, backgroundColor: '#FF453A', alignItems: 'center', justifyContent: 'center' },
  cancel: { height: 48, borderRadius: 14, backgroundColor: C.line, alignItems: 'center', justifyContent: 'center' },
});
