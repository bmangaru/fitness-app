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
  easy: '3+ left',
  right: '1–2 left',
  pushed: '0 left /\n1–2 short',
  much: '3+ short /\nform broke',
};

/** The line under both titles: what reps in reserve means, and to think about all your sets. */
function Rir({ style }: { style?: object }) {
  return (
    <Text style={[{ color: C.sub, fontSize: 15, lineHeight: 20 }, style]}>
      <Text style={{ color: C.faint, fontWeight: '700' }}>Reps in reserve (RIR): </Text>
      how many more reps you could have done before failing. Think about your sets overall.
    </Text>
  );
}

/** Each face's colours for the Goal → Did table: the number and its box. */
const TONE: Record<Feel, { fg: string; bg: string }> = {
  easy: { fg: '#8FCBF2', bg: '#17324A' },
  right: { fg: '#4ADE80', bg: '#1E3A2A' },
  pushed: { fg: '#FFB25B', bg: '#3A2A17' },
  much: { fg: '#F28A7C', bg: '#3A1E1B' },
};

/**
 * "How was Chest Press?" after an exercise's last set: the question, then the four faces with
 * Lift's suggestion marked. You make the call. The (i) explains each face and shows each set's
 * goal against what you did, coloured by the face it earned. Closing counts as Just right.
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
        <SafeAreaView edges={['bottom']} style={{ paddingHorizontal: 18, paddingTop: 12, paddingBottom: 8, gap: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Pressable onPress={() => setInfo(false)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Back" style={st.round}>
              <Ionicons name="chevron-back" size={18} color={C.text} />
            </Pressable>
            <Text style={{ color: C.text, fontSize: 21, fontWeight: '800' }}>Picking a face</Text>
          </View>
          <Rir />

          {/* The faces in a row, like everywhere else, each with what it means. */}
          <View style={{ flexDirection: 'row', gap: 4 }}>
            {FEELS.map((f) => {
              const on = sug?.feel === f.id;
              return (
                <View key={f.id} style={{ flex: 1, alignItems: 'center', gap: 4 }} accessible accessibilityLabel={`${f.label}: ${MEANS[f.id].replace('\n', ' ')}${on ? ', suggested' : ''}`}>
                  <View style={[st.ring, on && { borderColor: C.blue }]}>
                    <Face id={f.id} size={44} />
                  </View>
                  <Text style={{ color: on ? C.text : C.faint, fontSize: 13, fontWeight: '700', textAlign: 'center', lineHeight: 16 }} numberOfLines={1} adjustsFontSizeToFit>
                    {f.label}
                  </Text>
                  <Text style={{ color: C.sub, fontSize: 11.5, textAlign: 'center', lineHeight: 14 }}>{MEANS[f.id]}</Text>
                  {on ? <Text style={st.tag}>SUGGESTED</Text> : <View style={{ height: 16 }} />}
                </View>
              );
            })}
          </View>

          {/* Why: each set's goal against what you did, coloured by the face that set earned. */}
          {sug && sug.feel && sug.tiles.length ? (
            <View style={st.why}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 6 }}>
                <Face id={sug.feel} size={32} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: C.text, fontSize: 15, fontWeight: '800' }}>{sug.headline}</Text>
                  <Text style={{ color: C.sub, fontSize: 12.5, lineHeight: 17 }}>{sug.why}</Text>
                </View>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 8 }}>
                <Text style={[st.col, { width: 40, textAlign: 'left' }]}>SET</Text>
                <View style={{ flex: 1 }} />
                <Text style={[st.col, { width: 58 }]}>GOAL</Text>
                <Text style={[st.col, { width: 58 }]}>DID</Text>
                <View style={{ width: 32 }} />
              </View>
              {sug.tiles.slice(0, 6).map((t, i) => (
                <View key={i} style={st.whyRow} accessible accessibilityLabel={`Set ${i + 1}: goal ${t.goalText ?? t.target ?? 'none'}, did ${t.reps}. ${FEELS.find((f) => f.id === t.feel)?.label}`}>
                  <Text style={{ width: 40, color: C.text, fontSize: 16, fontWeight: '800' }}>{i + 1}</Text>
                  <Text style={{ flex: 1, color: C.sub, fontSize: 12.5 }} numberOfLines={1}>
                    {sug.firstTime && t.weight ? `${t.weight} lb${i === 0 && sug.warmUp ? ' · warm-up?' : ''}` : ''}
                  </Text>
                  <View style={[st.box, { backgroundColor: C.card }]}>
                    <Text style={{ color: C.faint, fontSize: t.goalText ? 15 : 17, fontWeight: '800' }}>{t.goalText ?? t.target ?? '—'}</Text>
                  </View>
                  <View style={[st.box, { backgroundColor: TONE[t.feel].bg }]}>
                    <Text style={{ color: TONE[t.feel].fg, fontSize: 17, fontWeight: '800' }}>{t.reps}</Text>
                  </View>
                  <View style={{ width: 32, alignItems: 'center' }}>
                    <Face id={t.feel} size={28} />
                  </View>
                </View>
              ))}
              {sug.tip ? (
                <View style={st.tip}>
                  <View style={st.bulb}>
                    <Ionicons name="bulb-outline" size={16} color={C.blue} />
                  </View>
                  <Text style={{ flex: 1, color: '#BFDDFF', fontSize: 13, lineHeight: 18 }}>
                    <Text style={{ fontWeight: '800' }}>Tip: </Text>
                    {sug.tip}
                  </Text>
                </View>
              ) : null}
            </View>
          ) : null}
          <Button label="Got it" onPress={() => setInfo(false)} />
        </SafeAreaView>
      ) : a ? (
        <SafeAreaView edges={['bottom']} style={{ paddingHorizontal: 18, paddingTop: 14, paddingBottom: 16, gap: 22 }}>
          <View style={{ gap: 12 }}>
            <Text style={{ color: C.text, fontSize: 22, fontWeight: '800' }}>How was {a.name}?</Text>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
              <Rir style={{ flex: 1 }} />
              <Pressable onPress={() => setInfo(true)} hitSlop={10} accessibilityRole="button" accessibilityLabel="How to pick a face" style={st.info}>
                <Ionicons name="information" size={17} color={C.blue} />
              </Pressable>
            </View>
            {sug?.firstTime && sug.tiles[0]?.goalText ? (
              <View style={st.first}>
                <Ionicons name="star-outline" size={15} color={C.blue} />
                <Text style={{ flex: 1, color: C.blueSoft, fontSize: 13.5 }}>
                  First time: compared with your <Text style={{ fontWeight: '800' }}>{sug.tiles[0].goalText}</Text> goal
                </Text>
              </View>
            ) : null}
          </View>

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
                  accessibilityLabel={`${f.label}: ${MEANS[f.id].replace('\n', ' ')}${suggested ? ', suggested' : ''}`}
                  style={[st.face, on && { borderColor: FACES[f.id].color, backgroundColor: '#20262F' }]}
                >
                  <View style={[{ borderRadius: 30, padding: 2, borderWidth: 2.5, borderColor: 'transparent' }, suggested && !a.feel && { borderColor: C.blue }]}>
                    <Face id={f.id} size={46} animate={!a.feel} offset={i} playKey={plays[f.id]} />
                  </View>
                  <Text style={[st.faceLabel, (on || (suggested && !a.feel)) && { color: C.text }]} numberOfLines={1} adjustsFontSizeToFit>
                    {f.label}
                  </Text>
                  <Text style={st.mean}>{MEANS[f.id]}</Text>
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
    gap: 6,
    paddingTop: 12,
    paddingBottom: 10,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: 'transparent',
    backgroundColor: C.card,
  },
  faceLabel: { color: C.sub, fontSize: 12.5, fontWeight: '700', textAlign: 'center', lineHeight: 16 },
  mean: { color: C.sub, fontSize: 11, textAlign: 'center', lineHeight: 14, marginTop: -2 },
  tip: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginTop: 6, padding: 10, borderRadius: 12, backgroundColor: C.blueDeep },
  bulb: { width: 28, height: 28, borderRadius: 14, backgroundColor: '#1F4570', alignItems: 'center', justifyContent: 'center' },
  next: { borderRadius: 14, backgroundColor: C.blueDeep, padding: 12 },
  first: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 12, backgroundColor: C.blueDeep, paddingHorizontal: 12, paddingVertical: 9 },
  tag: { color: C.bg, backgroundColor: C.blue, fontSize: 9.5, fontWeight: '900', letterSpacing: 0.4, borderRadius: 999, paddingHorizontal: 6, paddingVertical: 2, overflow: 'hidden' },
  info: { width: 26, height: 26, borderRadius: 13, backgroundColor: C.blueDeep, alignItems: 'center', justifyContent: 'center' },
  round: { width: 36, height: 36, borderRadius: 18, backgroundColor: C.line, alignItems: 'center', justifyContent: 'center' },
  ring: { borderRadius: 30, padding: 2, borderWidth: 2.5, borderColor: 'transparent' },
  why: { borderRadius: 16, backgroundColor: '#20262F', padding: 12, gap: 6 },
  whyRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 8, paddingVertical: 6, borderRadius: 12, backgroundColor: C.line },
  col: { color: '#6B7482', fontSize: 11, fontWeight: '800', letterSpacing: 0.6, textAlign: 'center' },
  box: { width: 58, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
});
