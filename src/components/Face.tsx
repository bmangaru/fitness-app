// The workload faces, drawn like Pen Parentis' feeling faces (same 48×48 grid and ink), with one
// small move each that plays now and then. Reduce Motion gets still faces.
import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, View } from 'react-native';
import Svg, { Circle, Path, Text as SvgText } from 'react-native-svg';
import type { Feel } from '../types';

const INK = '#0E1116';
const DROP = '#5FA0D0';
const EYES = 'M16 20a2.2 2.2 0 1 0 4.4 0a2.2 2.2 0 1 0 -4.4 0 M27.6 20a2.2 2.2 0 1 0 4.4 0a2.2 2.2 0 1 0 -4.4 0';

export type FaceId = Feel | 'off';
type Move = 'bob' | 'nod' | 'jitter' | 'sink' | 'doze';

export const FACES: Record<FaceId, { color: string; move: Move; line: string; fill?: string; drop?: string; z?: boolean }> = {
  easy: { color: '#8FCBF2', move: 'bob', line: 'M15 21 q3 -3 6 0 M27 21 q3 -3 6 0 M17 29 q7 6 14 0' },
  right: { color: '#9BE08A', move: 'nod', line: 'M15 14 l6 1.5 M33 14 l-6 1.5 M16 28 q8 8 16 0', fill: EYES },
  pushed: { color: '#FFB25B', move: 'jitter', line: 'M15 17 l5 3 l-5 3 M33 17 l-5 3 l5 3 M16 29 h16 v6 h-16 z M20 29 v6 M24 29 v6 M28 29 v6', drop: 'M39 9 q-4 5 0 7 q4 -2 0 -7z' },
  much: { color: '#F28A7C', move: 'sink', line: 'M15 17 l6 6 M21 17 l-6 6 M27 17 l6 6 M33 17 l-6 6 M16 32 q2 -2 4 0 t4 0 t4 0 t4 0' },
  off: { color: '#B8B3E0', move: 'doze', line: 'M15 21 q3 2 6 0 M27 21 q3 2 6 0 M20 31 q4 -1.5 8 0', z: true },
};

let reduceMotion = false;
AccessibilityInfo.isReduceMotionEnabled?.()
  .then((v) => (reduceMotion = !!v))
  .catch(() => {});
AccessibilityInfo.addEventListener?.('reduceMotionChanged', (v) => (reduceMotion = !!v));

const MOVE_MS = 1100;
const REST_MS = 3200;

/** One face. `animate` plays its move now and then; `playKey` plays it at once (a tap). */
export default function Face({ id, size = 44, animate = false, offset = 0, playKey }: { id: FaceId; size?: number; animate?: boolean; offset?: number; playKey?: number }) {
  const f = FACES[id];
  const t = useRef(new Animated.Value(0)).current;
  const [still] = useState(() => reduceMotion);
  const live = animate && !still;

  useEffect(() => {
    if (!live) return undefined;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(t, { toValue: 0, duration: 0, useNativeDriver: true }),
        Animated.timing(t, { toValue: 1, duration: MOVE_MS, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.delay(REST_MS),
      ]),
    );
    const start = setTimeout(() => loop.start(), (offset * 370) % 3400);
    return () => {
      clearTimeout(start);
      loop.stop();
    };
  }, [live, offset, t]);

  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (still) return;
    t.setValue(0);
    Animated.timing(t, { toValue: 1, duration: MOVE_MS, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
  }, [playKey, still, t]);

  const u = size / 48;
  const kf = (vals: number[]) => t.interpolate({ inputRange: vals.map((_, i) => i / (vals.length - 1)), outputRange: vals });
  const deg = (vals: number[]) => t.interpolate({ inputRange: vals.map((_, i) => i / (vals.length - 1)), outputRange: vals.map((v) => `${v}deg`) });
  const moving = live || playKey != null;

  let transform: any[] = [];
  if (moving)
    switch (f.move) {
      case 'bob':
        transform = [{ translateY: kf([0, -3 * u, 0, -1.5 * u, 0]) }];
        break;
      case 'nod':
        transform = [{ translateY: kf([0, 1.5 * u, 0, 1.5 * u, 0]) }, { rotate: deg([0, 3, 0, 3, 0]) }];
        break;
      case 'jitter':
        transform = [{ translateX: kf([0, 0.8 * u, -0.8 * u, 0.8 * u, -0.6 * u, 0]) }];
        break;
      case 'sink':
        transform = [{ translateY: kf([0, 2 * u, 2 * u, 0]) }, { rotate: deg([0, 4, 4, 0]) }];
        break;
      case 'doze':
        transform = [{ translateY: kf([0, 1.5 * u, 1.5 * u, 0]) }];
        break;
    }

  const box = { position: 'absolute' as const, left: 0, top: 0, width: size, height: size };
  return (
    <View style={{ width: size, height: size }} accessibilityElementsHidden importantForAccessibility="no">
      <Animated.View style={{ width: size, height: size, transform }}>
        <Svg width={size} height={size} viewBox="0 0 48 48">
          <Circle cx="24" cy="24" r="20" fill={f.color} stroke={INK} strokeWidth={size < 28 ? 2.6 : 2} />
          <Path d={f.line} fill="none" stroke={INK} strokeWidth={size < 28 ? 3 : 2.2} strokeLinecap="round" strokeLinejoin="round" />
          {f.fill ? <Path d={f.fill} fill={INK} /> : null}
          {f.drop && !moving ? <Path d={f.drop} fill={DROP} /> : null}
        </Svg>
        {f.drop && moving ? (
          <Animated.View style={[box, { opacity: kf([1, 1, 0.2, 0, 1]), transform: [{ translateY: kf([0, 0, 4 * u, 6 * u, 0]) }] }]}>
            <Svg width={size} height={size} viewBox="0 0 48 48">
              <Path d={f.drop} fill={DROP} />
            </Svg>
          </Animated.View>
        ) : null}
      </Animated.View>
      {f.z && moving ? (
        <Animated.View pointerEvents="none" style={[box, { opacity: kf([0, 1, 1, 0]), transform: [{ translateY: kf([2 * u, 0, -2 * u, -5 * u]) }] }]}>
          <Svg width={size} height={size} viewBox="0 0 48 48" style={{ overflow: 'visible' }}>
            <SvgText x="37" y="12" fontSize="9" fontWeight="800" fill="#5B4FA8">
              z
            </SvgText>
          </Svg>
        </Animated.View>
      ) : null}
    </View>
  );
}
