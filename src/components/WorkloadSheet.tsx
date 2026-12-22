import React, { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as haptic from '../haptics';
import { FEELS } from '../plan';
import { C } from '../theme';
import type { Feel } from '../types';
import Face, { FACES } from './Face';
import { Button } from './ui';
import Sheet from './Sheet';

/**
 * "How was Chest Press?" after an exercise's last set: four faces. The answer is saved as soon as
 * you tap, and the sheet shows what that means for next time. Closing without an answer counts as
 * Just right.
 */
export default function WorkloadSheet({
  ask,
  onPick,
  onClose,
}: {
  ask: { name: string; summary: string; feel?: Feel; next: (f: Feel) => string } | null;
  onPick: (f: Feel) => void;
  onClose: () => void;
}) {
  // Keep the last question on screen while the sheet slides away.
  const kept = useRef(ask);
  if (ask) kept.current = ask;
  const a = kept.current;
  const [plays, setPlays] = useState<Partial<Record<Feel, number>>>({});

  const pick = (f: Feel) => {
    haptic.tick();
    setPlays((p) => ({ ...p, [f]: (p[f] ?? 0) + 1 }));
    onPick(f);
  };

  return (
    <Sheet visible={!!ask} onClose={onClose}>
      {a ? (
        <SafeAreaView edges={['bottom']} style={{ paddingHorizontal: 18, paddingTop: 12, paddingBottom: 8, gap: 16 }}>
          <View style={{ gap: 4 }}>
            <Text style={{ color: C.text, fontSize: 22, fontWeight: '800' }}>How was {a.name}?</Text>
            <Text style={{ color: C.sub, fontSize: 14 }}>{a.summary}</Text>
            <Text style={{ color: C.blueSoft, fontSize: 13, fontWeight: '600' }}>Think about your last set.</Text>
          </View>

          <View style={{ flexDirection: 'row', gap: 8 }}>
            {FEELS.map((f, i) => {
              const on = a.feel === f.id;
              return (
                <Pressable
                  key={f.id}
                  onPress={() => pick(f.id)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={f.label}
                  style={[st.face, on && { borderColor: FACES[f.id].color, backgroundColor: '#20262F' }]}
                >
                  <Face id={f.id} size={48} animate={!a.feel} offset={i} playKey={plays[f.id]} />
                  <Text style={[st.faceLabel, on && { color: C.text }]} numberOfLines={2}>
                    {f.id === 'pushed' ? 'Pushed my\nlimits' : f.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {a.feel ? (
            <View style={st.next}>
              <Text style={{ color: C.blueSoft, fontSize: 14, lineHeight: 20 }}>
                <Text style={{ fontWeight: '800' }}>Next time: </Text>
                {a.next(a.feel)}
              </Text>
            </View>
          ) : (
            <Text style={{ color: '#6B7482', fontSize: 13 }}>Not sure? Close this and it counts as Just right.</Text>
          )}

          <Button label={a.feel ? 'Done' : 'Skip'} kind="secondary" onPress={onClose} />
        </SafeAreaView>
      ) : null}
    </Sheet>
  );
}

const st = StyleSheet.create({
  face: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
    paddingTop: 12,
    paddingBottom: 10,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: 'transparent',
    backgroundColor: C.card,
  },
  faceLabel: { color: C.sub, fontSize: 12, fontWeight: '700', textAlign: 'center', lineHeight: 15 },
  next: { borderRadius: 14, backgroundColor: C.blueDeep, padding: 12 },
});
