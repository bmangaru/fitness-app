import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as haptic from '../haptics';
import { FEELS } from '../plan';
import type { Suggestion } from '../suggest';
import { C } from '../theme';
import type { Feel } from '../types';
import Face, { FACES } from './Face';
import { Button } from './ui';
import Sheet from './Sheet';

/** What each face means, as reps left on your last set. */
const MEANS: Record<Feel, string> = {
  easy: '3+ more reps left. Felt light.',
  right: '1–2 reps left. Hard but clean.',
  pushed: 'Last rep was a grind. 0 left.',
  much: 'Missed reps or form broke.',
};

/**
 * "How was Chest Press?" after an exercise's last set. Top to bottom: the question, your sets as
 * tiles against today's target, then the four faces with Lift's suggestion marked. You make the
 * call. The (i) explains each face. Closing without an answer counts as Just right.
 */
export default function WorkloadSheet({
  ask,
  onPick,
  onClose,
}: {
  ask: { name: string; summary: string; feel?: Feel; next: (f: Feel) => string; suggest?: Suggestion } | null;
  onPick: (f: Feel) => void;
  onClose: () => void;
}) {
  // Keep the last question on screen while the sheet slides away.
  const kept = useRef(ask);
  if (ask) kept.current = ask;
  const a = kept.current;
  const [plays, setPlays] = useState<Partial<Record<Feel, number>>>({});
  const [info, setInfo] = useState(false);
  useEffect(() => {
    if (!ask) setInfo(false);
  }, [ask]);

  const pick = (f: Feel) => {
    haptic.tick();
    setPlays((p) => ({ ...p, [f]: (p[f] ?? 0) + 1 }));
    onPick(f);
  };
  const sug = a?.suggest;

  return (
    <Sheet visible={!!ask} onClose={onClose}>
      {a && info ? (
        <SafeAreaView edges={['bottom']} style={{ paddingHorizontal: 18, paddingTop: 12, paddingBottom: 8, gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Pressable onPress={() => setInfo(false)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Back" style={st.round}>
              <Ionicons name="chevron-back" size={18} color={C.text} />
            </Pressable>
            <Text style={{ color: C.text, fontSize: 21, fontWeight: '800' }}>Picking a face</Text>
          </View>
          <Text style={{ color: C.sub, fontSize: 14, lineHeight: 20 }}>Think about your last set. How many more reps could you have done?</Text>
          <View style={{ gap: 4 }}>
            {FEELS.map((f) => {
              const on = sug?.feel === f.id;
              return (
                <View key={f.id} style={[st.infoRow, on && { backgroundColor: C.blueDeep, borderColor: C.blue }]}>
                  <Face id={f.id} size={40} />
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text style={{ color: C.text, fontSize: 15, fontWeight: '700' }}>{f.label}</Text>
                      {on ? <Text style={st.tag}>SUGGESTED</Text> : null}
                    </View>
                    <Text style={{ color: C.sub, fontSize: 13 }}>{MEANS[f.id]}</Text>
                  </View>
                </View>
              );
            })}
          </View>
          {sug ? (
            <View style={st.why}>
              <View style={{ flexDirection: 'row', gap: 4 }}>
                {sug.tiles.slice(0, 5).map((t, i) => (
                  <View key={i} style={[st.mini, { backgroundColor: t.hit ? '#4ADE80' : '#F2C14E' }]}>
                    <Text style={{ color: C.bg, fontSize: 12, fontWeight: '800' }}>{t.reps}</Text>
                  </View>
                ))}
              </View>
              <Text style={{ flex: 1, color: '#BBF7D0', fontSize: 13, fontWeight: '600', lineHeight: 18 }}>Why: {sug.why}</Text>
            </View>
          ) : null}
          <Button label="Got it" onPress={() => setInfo(false)} />
        </SafeAreaView>
      ) : a ? (
        <SafeAreaView edges={['bottom']} style={{ paddingHorizontal: 18, paddingTop: 12, paddingBottom: 8, gap: 14 }}>
          <View style={{ gap: 4 }}>
            <Text style={{ color: C.text, fontSize: 22, fontWeight: '800' }}>How was {a.name}?</Text>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
              <Text style={{ flex: 1, color: C.sub, fontSize: 15, lineHeight: 20 }}>Think about your last set. How many more reps could you have done?</Text>
              <Pressable onPress={() => setInfo(true)} hitSlop={10} accessibilityRole="button" accessibilityLabel="How to pick a face" style={st.info}>
                <Ionicons name="information" size={17} color={C.blue} />
              </Pressable>
            </View>
          </View>

          {sug && sug.tiles.length ? (
            <View style={{ gap: 6 }}>
              <Text style={st.label}>YOUR SETS · {a.summary.toUpperCase()}</Text>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {sug.tiles.slice(0, 5).map((t, i) => (
                  <View key={i} style={[st.tile, { backgroundColor: t.hit ? C.greenDeep : '#332B14' }]} accessible accessibilityLabel={`Set ${i + 1}: ${t.reps}${t.target != null ? ` of ${t.target}` : ''} reps`}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
                      <Text style={{ color: C.sub, fontSize: 10.5, fontWeight: '800' }}>SET {i + 1}</Text>
                      <Text style={{ color: t.hit ? '#4ADE80' : '#F2C14E', fontSize: 17, fontWeight: '800' }}>
                        {t.reps}
                        {t.target != null ? <Text style={{ color: C.sub, fontSize: 12, fontWeight: '600' }}>/{t.target}</Text> : null}
                      </Text>
                    </View>
                    <View style={{ height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.1)', overflow: 'hidden' }}>
                      <View style={{ height: 5, width: `${t.target ? Math.min(100, (t.reps / t.target) * 100) : 100}%`, backgroundColor: t.hit ? '#4ADE80' : '#F2C14E' }} />
                    </View>
                  </View>
                ))}
              </View>
              {sug.win ? (
                <View style={st.win}>
                  <Ionicons name="arrow-up" size={13} color="#4ADE80" />
                  <Text style={{ color: '#4ADE80', fontSize: 13, fontWeight: '800' }}>{sug.win}</Text>
                </View>
              ) : null}
            </View>
          ) : null}

          <View style={{ flexDirection: 'row', gap: 8 }}>
            {FEELS.map((f, i) => {
              const on = a.feel === f.id;
              const suggested = sug?.feel === f.id;
              return (
                <Pressable
                  key={f.id}
                  onPress={() => pick(f.id)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`${f.label}${suggested ? ', suggested' : ''}`}
                  style={[st.face, on && { borderColor: FACES[f.id].color, backgroundColor: '#20262F' }]}
                >
                  <View style={[{ borderRadius: 30, padding: 2, borderWidth: 2.5, borderColor: 'transparent' }, suggested && !a.feel && { borderColor: C.blue }]}>
                    <Face id={f.id} size={46} animate={!a.feel} offset={i} playKey={plays[f.id]} />
                  </View>
                  <Text style={[st.faceLabel, (on || (suggested && !a.feel)) && { color: C.text }]} numberOfLines={2}>
                    {f.id === 'pushed' ? 'Pushed my\nlimits' : f.label}
                  </Text>
                  {suggested ? <Text style={st.tag}>SUGGESTED</Text> : <View style={{ height: 16 }} />}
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
          ) : null}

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
    gap: 5,
    paddingTop: 10,
    paddingBottom: 8,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: 'transparent',
    backgroundColor: C.card,
  },
  faceLabel: { color: C.sub, fontSize: 12, fontWeight: '700', textAlign: 'center', lineHeight: 15 },
  next: { borderRadius: 14, backgroundColor: C.blueDeep, padding: 12 },
  tag: { color: C.bg, backgroundColor: C.blue, fontSize: 9.5, fontWeight: '900', letterSpacing: 0.4, borderRadius: 999, paddingHorizontal: 6, paddingVertical: 2, overflow: 'hidden' },
  info: { width: 26, height: 26, borderRadius: 13, backgroundColor: C.blueDeep, alignItems: 'center', justifyContent: 'center' },
  round: { width: 36, height: 36, borderRadius: 18, backgroundColor: C.line, alignItems: 'center', justifyContent: 'center' },
  label: { color: '#6B7482', fontSize: 11.5, fontWeight: '800', letterSpacing: 0.4 },
  tile: { flex: 1, gap: 5, paddingHorizontal: 9, paddingVertical: 8, borderRadius: 12 },
  win: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', backgroundColor: C.greenDeep, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 9, borderRadius: 14, borderWidth: 1.5, borderColor: 'transparent' },
  why: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 12, backgroundColor: C.greenDeep },
  mini: { width: 22, height: 22, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
});
