import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as haptic from '../haptics';
import type { Plateau } from '../plateau';
import { C } from '../theme';
import Face from './Face';
import Sheet from './Sheet';
import { Button } from './ui';

const AMBER = '#F2C14E';
const AMBER_DEEP = '#332B14';
const AMBER_TEXT = '#FBE7A8';

/**
 * The plateau coach, at the top of a stuck exercise: where you're stuck, the faces of the last
 * three sessions, what did go up, and three choices. The suggested one is first and bright.
 */
export default function PlateauCard({ plateau, onLight, onSwap, onKeep }: { plateau: Plateau; onLight: () => void; onSwap: () => void; onKeep: () => void }) {
  const [info, setInfo] = useState(false);
  const light = { title: 'Lighter week', sub: '2 sessions: fewer sets, a bit lighter', go: onLight };
  const swap = { title: 'Swap it for a few weeks', sub: 'A similar exercise, then come back', go: onSwap };
  const [first, second] = plateau.suggest === 'light' ? [light, swap] : [swap, light];

  return (
    <View style={{ borderRadius: 14, backgroundColor: AMBER_DEEP, borderWidth: 1, borderColor: '#5A4A1C', padding: 12, gap: 10, marginTop: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ width: 30, height: 30, borderRadius: 9, backgroundColor: '#4A3D16', alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="pause" size={16} color={AMBER} />
        </View>
        <Text style={{ flex: 1, color: AMBER_TEXT, fontSize: 15, fontWeight: '800' }}>
          Stuck at {plateau.at} for {plateau.sessions} sessions
        </Text>
        <Pressable onPress={() => setInfo(true)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Why Lift suggests this">
          <Ionicons name="information-circle-outline" size={22} color={AMBER} />
        </Pressable>
      </View>

      {/* The visual reason: how the last three felt, and what did go up. */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#2A2412', borderRadius: 999, paddingVertical: 3, paddingLeft: 4, paddingRight: 10 }}>
          {plateau.faces.map((f, i) => (
            <Face key={i} id={f} size={20} />
          ))}
          <Text style={{ color: '#C9B77A', fontSize: 12, fontWeight: '700', marginLeft: 2 }}>{plateau.tired ? 'Tired, not weak' : 'Last 3'}</Text>
        </View>
        {plateau.win ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: C.greenDeep, borderRadius: 999, paddingVertical: 4, paddingHorizontal: 10 }}>
            <Ionicons name="arrow-up" size={13} color="#4ADE80" />
            <Text style={{ color: '#4ADE80', fontSize: 12, fontWeight: '800' }}>{plateau.win}</Text>
          </View>
        ) : null}
      </View>

      <Pressable
        onPress={() => {
          haptic.tap();
          first.go();
        }}
        accessibilityRole="button"
        style={{ flexDirection: 'row', alignItems: 'center', borderRadius: 11, backgroundColor: AMBER, paddingHorizontal: 12, paddingVertical: 10 }}
      >
        <View style={{ flex: 1 }}>
          <Text style={{ color: '#1A1508', fontSize: 15, fontWeight: '800' }}>{first.title}</Text>
          <Text style={{ color: '#1A1508', fontSize: 12, fontWeight: '600' }}>{first.sub}</Text>
        </View>
        <Text style={{ color: '#1A1508', fontSize: 11, fontWeight: '800', opacity: 0.75 }}>SUGGESTED</Text>
      </Pressable>
      <Pressable
        onPress={() => {
          haptic.tap();
          second.go();
        }}
        accessibilityRole="button"
        style={{ borderRadius: 11, backgroundColor: '#262C36', paddingHorizontal: 12, paddingVertical: 10 }}
      >
        <Text style={{ color: C.text, fontSize: 15, fontWeight: '700' }}>{second.title}</Text>
        <Text style={{ color: C.sub, fontSize: 12 }}>{second.sub}</Text>
      </Pressable>
      <Pressable
        onPress={() => {
          haptic.tap();
          onKeep();
        }}
        accessibilityRole="button"
        hitSlop={4}
        style={{ alignItems: 'center', paddingVertical: 4 }}
      >
        <Text style={{ color: C.sub, fontSize: 14 }}>Keep going as planned</Text>
      </Pressable>

      <Sheet visible={info} onClose={() => setInfo(false)}>
        <SafeAreaView edges={['bottom']} style={{ paddingHorizontal: 18, paddingTop: 12, paddingBottom: 8, gap: 14 }}>
          <Text style={{ color: C.text, fontSize: 21, fontWeight: '800' }}>Why Lift suggests this</Text>
          <Reason face={<Face id="pushed" size={30} />} title="Stalls are normal" text="Every lifter hits them. 3 sessions without a new best is when a small change helps most." />
          <Reason face={<Face id="much" size={30} />} title="Tired, not weak" text="Hard faces and off days add up. A lighter week (fewer sets, about 90% of the weight, 2–3 reps left) lets that wear off. Strength coaches agree on this; a full week off can cost a little strength, so you keep training." />
          <Reason face={<Face id="easy" size={30} />} title="Or a fresh angle" text="If you're not tired, a similar exercise for a few weeks can get things moving. Swapping now and then helps; swapping every session doesn't." />
          <Text style={{ color: '#6B7482', fontSize: 11.5, lineHeight: 16 }}>Based on: ACSM progression guidelines (2009); deload consensus, Bell et al. (2023); one-week deload study, Coleman et al. (2024); exercise variation review, Kassiano et al. (2022).</Text>
          <Button label="Got it" onPress={() => setInfo(false)} />
        </SafeAreaView>
      </Sheet>
    </View>
  );
}

function Reason({ face, title, text }: { face: React.ReactNode; title: string; text: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
      {face}
      <View style={{ flex: 1 }}>
        <Text style={{ color: C.text, fontSize: 15, fontWeight: '700' }}>{title}</Text>
        <Text style={{ color: C.sub, fontSize: 13, lineHeight: 18 }}>{text}</Text>
      </View>
    </View>
  );
}
