import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { ActionSheetIOS, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Nav } from '../../App';
import MuscleBadge from '../components/MuscleIcon';
import { Button, TopBar } from '../components/ui';
import * as haptic from '../haptics';
import { isNumberNote, stepNote, suggestionsFor } from '../notes';
import { useData } from '../store';
import { C } from '../theme';
import type { SetupNote } from '../types';

/**
 * Cue and setup notes for one exercise: the cue shown under its name, then seat height, bench
 * angle, pin… Numbers get − and +; anything else is a word you type. Saved as you go.
 */
export default function SetupNotesScreen({ id, nav }: { id: string; nav: Nav }) {
  const { data, update } = useData();
  const ex = data.exercises.find((e) => e.id === id);
  if (!ex) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
        <TopBar onBack={() => nav.back()} title="Cue and setup notes" />
      </SafeAreaView>
    );
  }
  const notes = ex.notes ?? [];
  const save = (next: SetupNote[]) => update((d) => ({ ...d, exercises: d.exercises.map((e) => (e.id === id ? { ...e, notes: next } : e)) }));
  const setAt = (i: number, patch: Partial<SetupNote>) => save(notes.map((n, j) => (j === i ? { ...n, ...patch } : n)));

  const add = (label: string) => {
    haptic.tap();
    const ask = (name: string) =>
      Alert.prompt(name, 'A number (like 4) gets − and + buttons. Words work too ("Wide bar").', (v) => v.trim() && save([...notes, { label: name, value: v.trim() }]), 'plain-text', '');
    if (label) return ask(label);
    Alert.prompt('Name the setting', 'For example "Seat" or "Bench angle".', (n) => n.trim() && ask(n.trim()), 'plain-text', '');
  };

  const editNote = (i: number) => {
    const n = notes[i];
    ActionSheetIOS.showActionSheetWithOptions(
      { title: n.label, options: ['Change value', 'Rename', 'Remove', 'Cancel'], destructiveButtonIndex: 2, cancelButtonIndex: 3, userInterfaceStyle: 'dark' },
      (k) => {
        if (k === 0) Alert.prompt(n.label, undefined, (v) => v.trim() && setAt(i, { value: v.trim() }), 'plain-text', n.value);
        if (k === 1) Alert.prompt('Rename', undefined, (v) => v.trim() && setAt(i, { label: v.trim() }), 'plain-text', n.label);
        if (k === 2) save(notes.filter((_, j) => j !== i));
      },
    );
  };

  const editCue = () => Alert.prompt('Cue', `Shown under ${ex.name} every time.`, (t) => update((d) => ({ ...d, exercises: d.exercises.map((e) => (e.id === id ? { ...e, cue: t.trim() } : e)) })), 'plain-text', ex.cue);

  const used = new Set(notes.map((n) => n.label.toLowerCase()));
  const chips = suggestionsFor(ex.equipment).filter((s) => !used.has(s.toLowerCase()));

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top', 'bottom']}>
      <TopBar onBack={() => nav.back()} title="Cue and setup notes" />
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 4, gap: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <MuscleBadge muscle={ex.muscle} size={36} />
          <Text style={{ color: C.text, fontSize: 20, fontWeight: '800', flex: 1 }} numberOfLines={1}>
            {ex.name}
          </Text>
        </View>

        <Text style={st.label}>CUE</Text>
        <Pressable onPress={editCue} style={[st.card, st.row]} accessibilityRole="button" accessibilityLabel={ex.cue ? `Cue: ${ex.cue}. Change` : 'Add a cue'}>
          <Ionicons name="chatbox-ellipses-outline" size={20} color={C.blue} />
          <Text style={{ flex: 1, color: ex.cue ? C.text : C.sub, fontSize: 16 }}>{ex.cue || 'Add a cue, like “Push hips back”'}</Text>
          <Ionicons name="pencil" size={16} color={C.sub} />
        </Pressable>

        <Text style={[st.label, { marginBottom: -6 }]}>SETUP NOTES</Text>
        {notes.length ? (
          <View style={st.card}>
            {notes.map((n, i) => (
              <View key={`${n.label}-${i}`} style={[st.row, i < notes.length - 1 && st.divider]}>
                <Pressable onPress={() => editNote(i)} style={{ flex: 1 }} accessibilityRole="button" accessibilityHint="Change, rename or remove">
                  <Text style={{ color: C.text, fontSize: 16 }}>{n.label}</Text>
                </Pressable>
                {isNumberNote(n.value) ? (
                  <>
                    <Pressable onPress={() => (haptic.tap(), setAt(i, { value: stepNote(n.value, -1) }))} style={st.step} accessibilityLabel={`${n.label} down`}>
                      <Ionicons name="remove" size={22} color={C.text} />
                    </Pressable>
                    <Text style={st.num}>{n.value}</Text>
                    <Pressable onPress={() => (haptic.tap(), setAt(i, { value: stepNote(n.value, 1) }))} style={st.step} accessibilityLabel={`${n.label} up`}>
                      <Ionicons name="add" size={22} color={C.text} />
                    </Pressable>
                  </>
                ) : (
                  <Pressable onPress={() => editNote(i)} style={st.word}>
                    <Text style={{ color: C.blueSoft, fontSize: 14, fontWeight: '700' }}>{n.value}</Text>
                  </Pressable>
                )}
              </View>
            ))}
          </View>
        ) : (
          <Text style={{ color: C.sub, fontSize: 15, lineHeight: 21 }}>Nothing saved yet. Add the settings you always have to remember, like the seat height or bench angle.</Text>
        )}

        <Text style={st.label}>ADD A SETTING</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {chips.map((c) => (
            <Pressable key={c} onPress={() => add(c)} style={st.chip} accessibilityRole="button">
              <Text style={{ color: C.text, fontSize: 14 }}>+ {c}</Text>
            </Pressable>
          ))}
          <Pressable onPress={() => add('')} style={[st.chip, { backgroundColor: 'transparent', borderWidth: 1, borderStyle: 'dashed', borderColor: '#4A5260' }]} accessibilityRole="button">
            <Text style={{ color: C.sub, fontSize: 14 }}>Other…</Text>
          </Pressable>
        </View>
        <Text style={{ color: '#6B7482', fontSize: 13, lineHeight: 18 }}>The cue shows under the exercise’s name; the notes show in its “…” menu. Tap a setting’s name to change, rename or remove it.</Text>
        <Button label="Done" onPress={() => nav.back()} />
      </ScrollView>
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  card: { backgroundColor: C.card, borderRadius: 16, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 14, minHeight: 60 },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  step: { width: 40, height: 40, borderRadius: 12, backgroundColor: C.line, alignItems: 'center', justifyContent: 'center' },
  num: { minWidth: 34, textAlign: 'center', color: C.text, fontSize: 22, fontWeight: '800' },
  word: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: C.blueDeep },
  label: { color: C.sub, fontSize: 12, fontWeight: '700', letterSpacing: 0.6, marginHorizontal: 4 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: C.line },
});
