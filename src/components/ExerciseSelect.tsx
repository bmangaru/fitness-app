import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { tap } from '../haptics';
import { MUSCLE_ORDER, MUSCLES } from '../library';
import { C, GROUPS } from '../theme';
import type { Exercise } from '../types';
import MuscleBadge from './MuscleIcon';

export type ExerciseInfo = { exercise: Pick<Exercise, 'id' | 'name' | 'muscle'>; sessions: number; last: string };

/**
 * One picker for "Your exercises": the muscle sits in small text above the name
 * ("CHEST · 3 SESSIONS"). Open, it lists only exercises you've logged, grouped by muscle, with
 * a search box at the top.
 */
export default function ExerciseSelect({ items, selected, onSelect }: { items: ExerciseInfo[]; selected: string; onSelect: (id: string) => void }) {
  const ref = useRef<React.ComponentRef<typeof View>>(null);
  const [at, setAt] = useState<{ x: number; y: number; w: number } | null>(null);
  const [query, setQuery] = useState('');
  const { height } = useWindowDimensions();
  const current = items.find((i) => i.exercise.id === selected) ?? items[0];

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const shown = items.filter((i) => !q || i.exercise.name.toLowerCase().includes(q) || MUSCLES[i.exercise.muscle].label.toLowerCase().includes(q));
    return MUSCLE_ORDER.map((m) => ({ muscle: m, rows: shown.filter((i) => i.exercise.muscle === m) })).filter((g) => g.rows.length);
  }, [items, query]);

  if (!current) return null;
  const open = () => {
    tap();
    setQuery('');
    ref.current?.measureInWindow((x, y, w, h) => setAt({ x, y: y + h + 6, w }));
  };
  const pick = (id: string) => {
    tap();
    setAt(null);
    onSelect(id);
  };
  const caption = `${MUSCLES[current.exercise.muscle].label.toUpperCase()} · ${current.sessions} SESSION${current.sessions === 1 ? '' : 'S'}`;

  return (
    <>
      <Pressable
        ref={ref}
        onPress={open}
        accessibilityRole="button"
        accessibilityLabel={`${current.exercise.name}, ${MUSCLES[current.exercise.muscle].label}. Change exercise`}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#262C36', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10 }}
      >
        <MuscleBadge muscle={current.exercise.muscle} size={30} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: '#6B7482', fontSize: 10.5, fontWeight: '800', letterSpacing: 0.6 }}>{caption}</Text>
          <Text style={{ color: C.text, fontSize: 16, fontWeight: '700' }} numberOfLines={1}>
            {current.exercise.name}
          </Text>
        </View>
        <Ionicons name="chevron-down" size={18} color={C.sub} />
      </Pressable>

      <Modal visible={!!at} transparent animationType="fade" onRequestClose={() => setAt(null)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' }} onPress={() => setAt(null)} accessibilityLabel="Close menu">
          {at ? (
            <Pressable
              onPress={() => {}}
              style={{ position: 'absolute', top: at.y, left: at.x, width: at.w, maxHeight: Math.max(260, height - at.y - 60), backgroundColor: '#2A2F38', borderRadius: 16, overflow: 'hidden', shadowColor: '#000', shadowOpacity: 0.45, shadowRadius: 18, shadowOffset: { width: 0, height: 10 } }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: 0.5, borderBottomColor: '#3A404B' }}>
                <Ionicons name="search" size={15} color="#6B7482" />
                <TextInput value={query} onChangeText={setQuery} placeholder="Search your exercises" placeholderTextColor="#6B7482" style={{ flex: 1, color: C.text, fontSize: 15, padding: 0 }} autoCorrect={false} returnKeyType="done" />
              </View>
              <ScrollView keyboardShouldPersistTaps="handled" bounces={false} contentContainerStyle={{ paddingBottom: 6 }}>
                {groups.length ? (
                  groups.map((g) => (
                    <View key={g.muscle}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 4 }}>
                        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: GROUPS[MUSCLES[g.muscle].group].color }} />
                        <Text style={{ color: C.sub, fontSize: 11, fontWeight: '800', letterSpacing: 0.6 }}>{MUSCLES[g.muscle].label.toUpperCase()}</Text>
                      </View>
                      {g.rows.map((r) => {
                        const on = r.exercise.id === current.exercise.id;
                        return (
                          <Pressable
                            key={r.exercise.id}
                            onPress={() => pick(r.exercise.id)}
                            accessibilityRole="menuitem"
                            accessibilityState={{ selected: on }}
                            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 9, backgroundColor: on || pressed ? '#343A45' : 'transparent' })}
                          >
                            <View style={{ flex: 1 }}>
                              <Text style={{ color: C.text, fontSize: 15, fontWeight: on ? '700' : '500' }} numberOfLines={1}>
                                {r.exercise.name}
                              </Text>
                              <Text style={{ color: C.sub, fontSize: 12 }}>
                                {r.sessions} session{r.sessions === 1 ? '' : 's'} · {r.last}
                              </Text>
                            </View>
                            {on ? <Ionicons name="checkmark" size={18} color={C.blue} /> : null}
                          </Pressable>
                        );
                      })}
                    </View>
                  ))
                ) : (
                  <Text style={{ color: C.sub, fontSize: 14, padding: 14 }}>No exercises match “{query.trim()}”.</Text>
                )}
              </ScrollView>
            </Pressable>
          ) : null}
        </Pressable>
      </Modal>
    </>
  );
}
