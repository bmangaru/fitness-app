import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { newId } from '../logic';
import { useData } from '../store';
import { C, GROUPS } from '../theme';
import type { Exercise, Group } from '../types';
import { Button, Card, Divider, GroupBadge, SectionLabel, s as ui } from './ui';

const ORDER: Group[] = ['push', 'pull', 'legs', 'core', 'other'];

/**
 * Pick one or more exercises. Typing a name that isn't in the list offers to create it.
 * `exclude` hides ones already added.
 */
export default function ExercisePicker({
  visible,
  exclude = [],
  onClose,
  onPick,
}: {
  visible: boolean;
  exclude?: string[];
  onClose: () => void;
  onPick: (ids: string[]) => void;
}) {
  const { data, update } = useData();
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<string[]>([]);

  const q = query.trim().toLowerCase();
  const list = useMemo(
    () => data.exercises.filter((e) => !exclude.includes(e.id) && (!q || e.name.toLowerCase().includes(q))),
    [data.exercises, exclude, q],
  );
  const exact = data.exercises.some((e) => e.name.toLowerCase() === q);

  const close = () => {
    setQuery('');
    setPicked([]);
    onClose();
  };

  const done = (ids: string[]) => {
    setQuery('');
    setPicked([]);
    onPick(ids);
  };

  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const create = () => {
    const e: Exercise = { id: newId(), name: query.trim(), group: 'other', cue: '', restSec: null };
    update((d) => ({ ...d, exercises: [...d.exercises, e] }));
    done([...picked, e.id]);
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
      <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['bottom']}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 20, paddingBottom: 12 }}>
          <Pressable onPress={close} hitSlop={8}>
            <Text style={{ color: C.blue, fontSize: 16 }}>Cancel</Text>
          </Pressable>
          <Text style={{ color: C.text, fontSize: 17, fontWeight: '700' }}>Add exercises</Text>
          <View style={{ width: 52 }} />
        </View>

        <View style={{ paddingHorizontal: 20, paddingBottom: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.card, borderRadius: 14, paddingHorizontal: 12 }}>
            <Ionicons name="search" size={18} color={C.sub} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search or type a new one"
              placeholderTextColor="#6B7482"
              style={{ flex: 1, color: C.text, fontSize: 16, paddingVertical: 12 }}
              autoCorrect={false}
              returnKeyType="done"
            />
          </View>
        </View>

        <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 24, gap: 16 }} keyboardShouldPersistTaps="handled">
          {q && !exact ? (
            <Card>
              <Pressable onPress={create} style={ui.row}>
                <Ionicons name="add-circle" size={24} color={C.blue} />
                <Text style={ui.rowText}>Create "{query.trim()}"</Text>
              </Pressable>
            </Card>
          ) : null}

          {ORDER.map((g) => {
            const items = list.filter((e) => e.group === g);
            if (!items.length) return null;
            return (
              <View key={g} style={{ gap: 8 }}>
                <SectionLabel>{GROUPS[g].label}</SectionLabel>
                <Card>
                  {items.map((e, i) => {
                    const on = picked.includes(e.id);
                    return (
                      <View key={e.id}>
                        {i > 0 ? <Divider /> : null}
                        <Pressable
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked: on }}
                          onPress={() => toggle(e.id)}
                          style={ui.row}
                        >
                          <GroupBadge group={e.group} />
                          <Text style={[ui.rowText, { flex: 1 }]}>{e.name}</Text>
                          <Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={on ? C.blue : '#4A5260'} />
                        </Pressable>
                      </View>
                    );
                  })}
                </Card>
              </View>
            );
          })}
        </ScrollView>

        <View style={{ paddingHorizontal: 20, paddingTop: 8 }}>
          <Button label={picked.length ? `Add ${picked.length} exercise${picked.length > 1 ? 's' : ''}` : 'Add exercises'} disabled={!picked.length} onPress={() => done(picked)} />
        </View>
      </SafeAreaView>
    </Modal>
  );
}
