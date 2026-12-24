import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as haptic from '../haptics';
import { SKIP_LABEL } from '../logic';
import { C } from '../theme';
import type { Muscle, SkipReason } from '../types';
import MuscleBadge from './MuscleIcon';
import Sheet from './Sheet';

type Icon = React.ComponentProps<typeof Ionicons>['name'];
const REASONS: { id: SkipReason; icon: Icon }[] = [
  { id: 'sore', icon: 'flame-outline' },
  { id: 'injury', icon: 'medkit-outline' },
  { id: 'equipment', icon: 'barbell-outline' },
  { id: 'time', icon: 'time-outline' },
];

/**
 * "Skip today?" for one exercise: an optional reason (2 × 2 tiles) and an optional note, both
 * saved with the workout and sent to the Google Sheet. Done sets stay; the rest are skipped.
 */
export default function SkipSheet({
  target,
  onSkip,
  onClose,
}: {
  target: { name: string; muscle: Muscle; sub: string; done: number; planned: number } | null;
  onSkip: (reason: SkipReason | undefined, note: string) => void;
  onClose: () => void;
}) {
  const kept = useRef(target);
  if (target) kept.current = target;
  const t = kept.current;
  const [reason, setReason] = useState<SkipReason | undefined>(undefined);
  const [note, setNote] = useState('');
  const [kb, setKb] = useState(0);

  // A fresh start each time it opens.
  useEffect(() => {
    if (target) {
      setReason(undefined);
      setNote('');
    }
  }, [target?.name]); // eslint-disable-line react-hooks/exhaustive-deps

  // The sheet has no keyboard handling of its own: lift the content above the keyboard.
  useEffect(() => {
    const show = Keyboard.addListener('keyboardWillShow', (e) => setKb(e.endCoordinates.height));
    const hide = Keyboard.addListener('keyboardWillHide', () => setKb(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const pick = (r: SkipReason) => {
    haptic.tick();
    setReason((cur) => (cur === r ? undefined : r));
  };

  return (
    <Sheet visible={!!target} onClose={onClose}>
      {t ? (
        <SafeAreaView edges={['bottom']} style={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: 10 + kb, gap: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <MuscleBadge muscle={t.muscle} size={40} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: C.text, fontSize: 19, fontWeight: '800' }} numberOfLines={1}>
                {t.name}
              </Text>
              <Text style={{ color: C.blue, fontSize: 13, fontWeight: '600' }}>{t.sub}</Text>
            </View>
          </View>

          <View style={{ gap: 4 }}>
            <Text style={{ color: C.text, fontSize: 20, fontWeight: '800' }}>Skip today?</Text>
            <Text style={{ color: C.sub, fontSize: 14, lineHeight: 19 }}>
              {t.done ? `Your ${t.done} done set${t.done === 1 ? '' : 's'} stay. ` : ''}It stays in your routine. Skipped sets never count against your progress.
            </Text>
          </View>

          <View style={{ gap: 6 }}>
            <Text style={st.label}>REASON (OPTIONAL)</Text>
            <View style={{ gap: 10 }}>
              {[REASONS.slice(0, 2), REASONS.slice(2)].map((pair, row) => (
                <View key={row} style={{ flexDirection: 'row', gap: 10 }}>
                  {pair.map((r) => {
                    const on = reason === r.id;
                    return (
                      <Pressable
                        key={r.id}
                        onPress={() => pick(r.id)}
                        style={[st.reason, on && { backgroundColor: C.blueDeep, borderColor: C.blue }]}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: on }}
                        accessibilityLabel={SKIP_LABEL[r.id]}
                      >
                        <Ionicons name={r.icon} size={20} color={on ? C.blue : C.faint} />
                        <Text style={{ color: on ? C.text : C.faint, fontSize: 15, fontWeight: '600' }} numberOfLines={1}>
                          {SKIP_LABEL[r.id]}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              ))}
            </View>
          </View>

          <View style={st.note}>
            <Ionicons name="document-text-outline" size={18} color={C.sub} style={{ marginTop: 2 }} />
            <View style={{ flex: 1 }}>
              <TextInput
                value={note}
                onChangeText={setNote}
                placeholder="Add a note, like “Left forearm, sore since Tuesday”"
                placeholderTextColor="#6B7482"
                multiline
                maxLength={200}
                style={{ color: C.text, fontSize: 15, lineHeight: 20, minHeight: 22, padding: 0 }}
                accessibilityLabel="Note, optional"
              />
              <Text style={{ color: '#5B6472', fontSize: 12, marginTop: 4 }}>Note (optional) · saved with today’s workout and your Sheet</Text>
            </View>
          </View>

          <Pressable
            onPress={() => {
              haptic.tap();
              Keyboard.dismiss();
              onSkip(reason, note);
            }}
            style={({ pressed }) => [st.go, pressed && { opacity: 0.85 }]}
            accessibilityRole="button"
          >
            <Text style={{ color: C.bg, fontSize: 17, fontWeight: '700' }} numberOfLines={1}>
              {t.done ? `Skip the other ${t.planned - t.done} set${t.planned - t.done === 1 ? '' : 's'}` : `Skip ${t.name}`}
            </Text>
          </Pressable>
          <Text style={{ color: '#5B6472', fontSize: 12.5, textAlign: 'center', marginTop: -4 }}>Tap a reason again to clear it</Text>
        </SafeAreaView>
      ) : null}
    </Sheet>
  );
}

const st = StyleSheet.create({
  label: { color: C.sub, fontSize: 12, fontWeight: '700', letterSpacing: 0.8 },
  reason: {
    flex: 1,
    height: 54,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: 'transparent',
    backgroundColor: '#232932',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
  },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, backgroundColor: '#232932', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12 },
  go: { height: 52, borderRadius: 16, backgroundColor: C.orange, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
});
