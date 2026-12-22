import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Dimensions, Easing, Modal, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import * as haptic from '../haptics';
import { amountText, Earned, MedalProgress, Tier, TIER_LABEL } from '../progress';
import { C } from '../theme';
import Medal, { TIER_INK } from './Medal';

// The new-medal celebration, from Pen Parentis: a page of its own after Save, one page per
// tier, nothing moves on until you tap. The party grows with the tier:
//   Bronze  — a gentle pop and a soft glow
//   Silver  — pop, a shine across the medal, a light sprinkle
//   Gold    — a bigger bounce, turning rays, a confetti burst
//   Diamond — confetti that keeps falling, rays, a pulsing glow and a repeating shine
// Reduce Motion turns the movement off.

/** The item for a medal's current tier, to celebrate it again from the Medals page. */
export function replayItem(p: MedalProgress): Earned | null {
  return p.tier ? { ...p, earnedTier: p.tier, earnedTierIndex: p.tierIndex, threshold: p.tiers[p.tierIndex] } : null;
}

const TIER_FX: Record<Tier, { kicker: string; confetti: number; rain?: boolean; rays: boolean; shine: boolean; colors: string[]; msg: (m: Earned) => string }> = {
  bronze: { kicker: 'NEW MEDAL', confetti: 0, rays: false, shine: false, colors: ['#EDBB8A', '#C9884F', '#F6E3D0'], msg: (m) => (m.monthly ? 'Your first medal this month. A good start!' : 'A good start. Every set counts.') },
  silver: { kicker: 'NEW MEDAL', confetti: 26, rays: false, shine: true, colors: ['#FFFFFF', '#D9DEE7', '#A3ACBD', '#8E98AB'], msg: () => 'That’s real work, week after week.' },
  gold: { kicker: 'GOLD!', confetti: 70, rays: true, shine: true, colors: ['#F6DD93', '#F2C14E', '#C8912B', '#FFF3C4'], msg: () => 'Gold. That takes showing up again and again.' },
  diamond: { kicker: '✦  DIAMOND  ✦', confetti: 90, rain: true, rays: true, shine: true, colors: ['#B89CFF', '#8FE3FF', '#F2C14E', '#E6FBFF', '#7C9BFF'], msg: () => 'The very top. Most people never get here.' },
};
const GLOW: Record<Tier, string> = { bronze: 'rgba(237,187,138,0.35)', silver: 'rgba(217,222,231,0.35)', gold: 'rgba(242,193,78,0.35)', diamond: 'rgba(184,156,255,0.45)' };
const RAY: Record<string, string> = { gold: 'rgba(242,193,78,0.22)', diamond: 'rgba(184,156,255,0.25)' };

const title = (m: Earned, tier: Tier) => (m.monthly ? `${TIER_LABEL[tier]} · ${m.name}` : `${TIER_LABEL[tier]} ${m.name}`);

function shareMedal(m: Earned, tier: Tier) {
  const what = m.monthly ? `the ${TIER_LABEL[tier]} medal for ${m.when}, “${m.name}”` : `the ${TIER_LABEL[tier]} ${m.name} medal`;
  Share.share({ message: `I just earned ${what} in Lift: ${amountText(m, m.threshold)}! 🏋️` }).catch(() => {});
}

export default function MedalPopup({ medals, onClose, onSeeMedals, replay = false }: { medals: Earned[]; onClose: () => void; onSeeMedals?: () => void; replay?: boolean }) {
  const [i, setI] = useState(0);
  const [calm, setCalm] = useState(false);
  const [again, setAgain] = useState(0);
  const insets = useSafeAreaInsets();
  useEffect(() => setI(0), [medals]);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled?.().then((v) => setCalm(!!v)).catch(() => {});
  }, []);

  const m = medals[Math.min(i, medals.length - 1)];
  useEffect(() => {
    if (m) haptic.success();
  }, [m]);
  if (!medals.length || !m) return null;
  const tier = m.earnedTier;
  const fx = TIER_FX[tier];
  const last = i >= medals.length - 1;
  const next = () => (last ? onClose() : setI(i + 1));

  return (
    <Modal visible animationType="fade" presentationStyle="fullScreen" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: C.bg }}>
        <Page key={`${m.id}-${tier}-${i}-${again}`} m={m} tier={tier} calm={calm} insets={insets} counter={medals.length > 1 ? `${i + 1} of ${medals.length}` : null} onReplay={() => setAgain((n) => n + 1)} onExit={medals.length === 1 ? onClose : null} onPrev={i > 0 ? () => setI(i - 1) : null}>
          <Pressable onPress={() => shareMedal(m, tier)} style={({ pressed }) => [st.btn, st.btnOut, pressed && { opacity: 0.85 }]} accessibilityRole="button">
            <Text style={[st.btnText, { color: C.text }]}>Share</Text>
          </Pressable>
          <Pressable onPress={next} style={({ pressed }) => [st.btn, { backgroundColor: C.blue }, pressed && { opacity: 0.85 }]} accessibilityRole="button">
            <Text style={[st.btnText, { color: C.bg }]}>{last ? (replay ? 'Close' : 'Done') : 'Next medal  ›'}</Text>
          </Pressable>
          {!replay && onSeeMedals && last ? (
            <Pressable onPress={onSeeMedals} hitSlop={8} style={{ alignSelf: 'center', paddingVertical: 6 }} accessibilityRole="button">
              <Text style={{ color: C.blue, fontSize: 15, fontWeight: '700' }}>See my medals</Text>
            </Pressable>
          ) : null}
        </Page>
      </View>
    </Modal>
  );
}

function Page({ m, tier, calm, insets, counter, onReplay, onExit, onPrev, children }: { m: Earned; tier: Tier; calm: boolean; insets: { top: number; bottom: number }; counter: string | null; onReplay: () => void; onExit: (() => void) | null; onPrev: (() => void) | null; children: React.ReactNode }) {
  const fx = TIER_FX[tier];
  const pop = useRef(new Animated.Value(calm ? 1 : 0)).current;
  const glow = useRef(new Animated.Value(calm ? 1 : 0)).current;
  const spin = useRef(new Animated.Value(0)).current;
  const shine = useRef(new Animated.Value(0)).current;
  const big = tier === 'gold' || tier === 'diamond';
  const SIZE = 156;

  useEffect(() => {
    if (calm) return;
    Animated.parallel([
      // Grows into place and stops: no bounce, same easing as the rest of the suite.
      Animated.timing(pop, { toValue: 1, duration: big ? 520 : 380, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(glow, { toValue: 1, duration: 700, delay: 150, useNativeDriver: true }),
    ]).start();
    const loops: Animated.CompositeAnimation[] = [];
    if (fx.rays) {
      const l = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 18000, easing: Easing.linear, useNativeDriver: true }));
      l.start();
      loops.push(l);
    }
    if (fx.shine) {
      const sweep = Animated.timing(shine, { toValue: 1, duration: 1100, delay: 700, easing: Easing.out(Easing.quad), useNativeDriver: true });
      const l = tier === 'diamond' ? Animated.loop(Animated.sequence([sweep, Animated.timing(shine, { toValue: 0, duration: 0, useNativeDriver: true }), Animated.delay(1200)])) : sweep;
      l.start();
      loops.push(l);
    }
    let pulse: ReturnType<typeof setTimeout> | null = null;
    if (tier === 'diamond') {
      const l = Animated.loop(
        Animated.sequence([
          Animated.timing(glow, { toValue: 1.35, duration: 1200, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
          Animated.timing(glow, { toValue: 1, duration: 1200, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        ]),
      );
      pulse = setTimeout(() => l.start(), 900);
      loops.push(l);
    }
    return () => {
      if (pulse) clearTimeout(pulse);
      loops.forEach((l) => l.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const scale = pop.interpolate({ inputRange: [0, 1], outputRange: [0.2, 1] });
  const rotate = big ? pop.interpolate({ inputRange: [0, 1], outputRange: ['-18deg', '0deg'] }) : '0deg';

  return (
    <View style={{ flex: 1, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 16, paddingHorizontal: 24 }}>
      {fx.confetti && !calm ? <Confetti colors={fx.colors} count={fx.confetti} rain={fx.rain} /> : null}
      <View style={{ minHeight: 34, flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ flex: 1, alignItems: 'flex-start' }}>
          {onPrev ? (
            <Pressable onPress={onPrev} hitSlop={10} style={st.chip} accessibilityRole="button" accessibilityLabel="Previous medal">
              <Ionicons name="chevron-back" size={15} color={C.blueSoft} />
              <Text style={st.chipText}>Previous</Text>
            </Pressable>
          ) : onExit ? (
            <Pressable onPress={onExit} hitSlop={10} style={st.exit} accessibilityRole="button" accessibilityLabel="Close">
              <Ionicons name="close" size={18} color={C.text} />
            </Pressable>
          ) : null}
        </View>
        <View style={{ flex: 1, alignItems: 'center' }}>
          {counter ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <Ionicons name="ribbon-outline" size={14} color={C.sub} />
              <Text style={{ color: C.sub, fontSize: 13, fontWeight: '800' }}>{counter}</Text>
            </View>
          ) : null}
        </View>
        <View style={{ flex: 1, alignItems: 'flex-end' }}>
          <Pressable onPress={onReplay} hitSlop={10} style={st.chip} accessibilityRole="button" accessibilityLabel="Replay the animation">
            <Ionicons name="refresh" size={15} color={C.blueSoft} />
            <Text style={st.chipText}>Replay</Text>
          </Pressable>
        </View>
      </View>

      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontSize: 13, fontWeight: '800', letterSpacing: 1.6, color: tier === 'diamond' ? '#CFC2FF' : '#F2C14E' }}>{fx.kicker}</Text>
        <View style={{ width: 300, height: 260, alignItems: 'center', justifyContent: 'center' }}>
          {fx.rays ? (
            <Animated.View style={{ position: 'absolute', opacity: glow.interpolate({ inputRange: [0, 1, 2], outputRange: [0, 1, 1] }), transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }}>
              <Rays color={RAY[tier]} />
            </Animated.View>
          ) : null}
          <Animated.View style={{ position: 'absolute', width: 220, height: 220, borderRadius: 110, backgroundColor: GLOW[tier], opacity: glow.interpolate({ inputRange: [0, 1, 2], outputRange: [0, 0.9, 0.9] }), transform: [{ scale: glow }] }} />
          <Animated.View style={{ transform: [{ scale }, { rotate }] }}>
            <Medal medal={m} tier={tier} size={SIZE} />
            {fx.shine ? (
              <View pointerEvents="none" style={{ position: 'absolute', width: SIZE, height: SIZE, borderRadius: SIZE / 2, overflow: 'hidden' }}>
                <Animated.View style={{ position: 'absolute', top: -20, width: 34, height: SIZE + 40, backgroundColor: 'rgba(255,255,255,0.55)', transform: [{ translateX: shine.interpolate({ inputRange: [0, 1], outputRange: [-60, SIZE + 30] }) }, { rotate: '20deg' }] }} />
              </View>
            ) : null}
          </Animated.View>
        </View>
        <Text style={{ marginTop: 4, fontSize: 13, fontWeight: '800', letterSpacing: 1.4, color: TIER_INK[tier] }}>{TIER_LABEL[tier].toUpperCase()}</Text>
        <Text style={{ marginTop: 4, fontSize: 26, fontWeight: '800', textAlign: 'center', color: C.text }}>{title(m, tier)}</Text>
        {m.monthly ? <Text style={{ marginTop: 2, fontSize: 14, fontWeight: '600', color: C.sub }}>{m.when}’s medal</Text> : null}
        <Text style={{ marginTop: 8, fontSize: 15, fontWeight: '700', color: C.blueSoft }}>{amountText(m, m.threshold)}</Text>
        <Text style={{ marginTop: 8, fontSize: 15, lineHeight: 21, textAlign: 'center', maxWidth: 320, color: C.faint }}>{fx.msg(m)}</Text>
      </View>

      <View style={{ gap: 10 }}>{children}</View>
    </View>
  );
}

function Rays({ color, size = 420, n = 14 }: { color: string; size?: number; n?: number }) {
  const c = size / 2;
  const paths: string[] = [];
  for (let k = 0; k < n; k++) {
    const a0 = (k / n) * Math.PI * 2;
    const a1 = a0 + Math.PI / n / 1.6;
    paths.push(`M${c},${c} L${c + c * Math.cos(a0)},${c + c * Math.sin(a0)} L${c + c * Math.cos(a1)},${c + c * Math.sin(a1)} Z`);
  }
  return (
    <Svg width={size} height={size}>
      {paths.map((d, k) => (
        <Path key={k} d={d} fill={color} />
      ))}
    </Svg>
  );
}

function Confetti({ colors: palette, count, rain }: { colors: string[]; count: number; rain?: boolean }) {
  const { width: W, height: H } = Dimensions.get('window');
  const burst = useMemo(
    () =>
      Array.from({ length: count }, (_, k) => {
        const a = Math.random() * Math.PI * 2;
        const sp = 90 + Math.random() * 190;
        return { v: new Animated.Value(0), color: palette[k % palette.length], dx: Math.cos(a) * sp, up: Math.min(-40, Math.sin(a) * sp - 90), fall: H * 0.45 + Math.random() * H * 0.3, w: 6 + Math.random() * 5, h: 9 + Math.random() * 7, spin: (Math.random() - 0.5) * 900, dur: 1700 + Math.random() * 1100 };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const drops = useMemo(
    () => (rain ? Array.from({ length: 34 }, (_, k) => ({ v: new Animated.Value(0), color: palette[k % palette.length], x: Math.random() * W, drift: (Math.random() - 0.5) * 60, w: 6 + Math.random() * 4, h: 9 + Math.random() * 6, spin: (Math.random() - 0.5) * 720, dur: 3200 + Math.random() * 2600, delay: Math.random() * 3000 })) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    const t = setTimeout(() => {
      Animated.parallel(burst.map((p) => Animated.timing(p.v, { toValue: 1, duration: p.dur, easing: Easing.out(Easing.quad), useNativeDriver: true }))).start();
    }, 280);
    const loops = drops.map((p) => Animated.loop(Animated.sequence([Animated.delay(p.delay), Animated.timing(p.v, { toValue: 1, duration: p.dur, easing: Easing.linear, useNativeDriver: true }), Animated.timing(p.v, { toValue: 0, duration: 0, useNativeDriver: true })])));
    loops.forEach((l) => l.start());
    return () => {
      clearTimeout(t);
      loops.forEach((l) => l.stop());
    };
  }, [burst, drops]);

  const ox = W / 2;
  const oy = H * 0.36;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, width: W, height: H }}>
      {burst.map((p, k) => (
        <Animated.View
          key={`b${k}`}
          style={{
            position: 'absolute', left: ox, top: oy, width: p.w, height: p.h, borderRadius: 2, backgroundColor: p.color,
            opacity: p.v.interpolate({ inputRange: [0, 0.05, 0.8, 1], outputRange: [0, 1, 1, 0] }),
            transform: [
              { translateX: p.v.interpolate({ inputRange: [0, 1], outputRange: [0, p.dx] }) },
              { translateY: p.v.interpolate({ inputRange: [0, 0.35, 1], outputRange: [0, p.up, p.fall] }) },
              { rotate: p.v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${p.spin}deg`] }) },
            ],
          }}
        />
      ))}
      {drops.map((p, k) => (
        <Animated.View
          key={`r${k}`}
          style={{
            position: 'absolute', left: p.x, top: -20, width: p.w, height: p.h, borderRadius: 2, backgroundColor: p.color,
            transform: [
              { translateY: p.v.interpolate({ inputRange: [0, 1], outputRange: [0, H + 40] }) },
              { translateX: p.v.interpolate({ inputRange: [0, 1], outputRange: [0, p.drift] }) },
              { rotate: p.v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${p.spin}deg`] }) },
            ],
          }}
        />
      ))}
    </View>
  );
}

const st = StyleSheet.create({
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 6, paddingHorizontal: 11, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.08)' },
  chipText: { fontSize: 13, fontWeight: '800', color: C.blueSoft },
  exit: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.1)' },
  btn: { minHeight: 54, borderRadius: 16, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 },
  btnOut: { borderWidth: 1.5, borderColor: C.line },
  btnText: { fontSize: 16, fontWeight: '700' },
});
