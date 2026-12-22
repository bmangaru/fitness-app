import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { clamp, FLICK, MOTION, settleDuration, settlesOpen, timing } from '../motion';
import { C } from '../theme';

const OPEN = 88; // how far a short swipe opens, showing the Delete button

/**
 * Swipe left to delete. The row follows your finger 1:1 and stops at the edge (no stretch).
 * A long swipe or a hard flick deletes; a short one rests with Delete showing, to tap.
 * Runs on the UI thread (Gesture Handler + Reanimated), so it stays smooth while React is busy.
 */
export default function SwipeRow({
  children,
  onDelete,
  onSwipe,
  background = C.card,
}: {
  children: React.ReactNode;
  /** Called once the row has slid away; play the delete haptic there. */
  onDelete: () => void;
  /** true while a finger is swiping (the page shouldn't scroll then). */
  onSwipe?: (active: boolean) => void;
  background?: string;
}) {
  const x = useSharedValue(0);
  const start = useSharedValue(0);
  const width = useSharedValue(300);
  const height = useSharedValue(0);
  // -1 = natural height; 0…1 = closing up after a delete (1 = full height).
  const shut = useSharedValue(-1);

  const swipe = (on: boolean) => onSwipe?.(on);
  // Sets are listed by position, so this same row shows the next set once the parent
  // removes this one: put it back in place at that moment.
  const removed = () => {
    onDelete();
    requestAnimationFrame(() => {
      x.value = 0;
      shut.value = -1;
    });
  };

  /** After sliding off: the gap closes up smoothly, then the set is removed. */
  const closeUp = () => {
    'worklet';
    shut.value = 1;
    shut.value = withTiming(0, timing(MOTION.base), (done) => {
      if (done) scheduleOnRN(removed);
    });
  };

  const slideAway = (velocity = 0) => {
    'worklet';
    const to = -width.value;
    x.value = withTiming(to, timing(settleDuration(to - x.value, velocity)), (done) => {
      if (done) closeUp();
    });
  };

  const drag = Gesture.Pan()
    // Only a mostly-sideways drag counts, so scrolling up and down still works.
    .activeOffsetX([-12, 12])
    .failOffsetY([-10, 10])
    .onStart(() => {
      start.value = x.value;
      scheduleOnRN(swipe, true);
    })
    .onUpdate((e) => {
      x.value = clamp(start.value + e.translationX, -width.value, 0);
    })
    .onEnd((e) => {
      const pos = x.value;
      const v = e.velocityX;
      // A hard flick left, or past halfway, deletes.
      if ((v < -FLICK * 2 && pos < -OPEN / 2) || pos < -width.value * 0.5) return slideAway(v);
      // Otherwise rest open (Delete showing) or closed: flick direction first, then which is nearer.
      const open = settlesOpen(-pos / OPEN, -v);
      const to = open ? -OPEN : 0;
      x.value = withTiming(to, timing(settleDuration(to - pos, v)));
    })
    .onFinalize(() => {
      scheduleOnRN(swipe, false);
    });

  const rowStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const wrapStyle = useAnimatedStyle(() => (shut.value < 0 ? {} : { height: height.value * shut.value, opacity: shut.value }));

  return (
    <Animated.View
      style={[st.wrap, wrapStyle]}
      onLayout={(e) => {
        width.value = e.nativeEvent.layout.width;
        if (shut.value < 0) height.value = e.nativeEvent.layout.height;
      }}
    >
      <View style={st.behind}>
        <Pressable
          onPress={() => {
            x.value = withTiming(-width.value, timing(MOTION.base), (done) => {
              if (done) closeUp();
            });
          }}
          style={st.delete}
          accessibilityRole="button"
          accessibilityLabel="Delete set"
        >
          <Text style={st.deleteText}>Delete</Text>
        </Pressable>
      </View>
      <GestureDetector gesture={drag}>
        <Animated.View style={[{ backgroundColor: background }, rowStyle]}>{children}</Animated.View>
      </GestureDetector>
    </Animated.View>
  );
}

const st = StyleSheet.create({
  wrap: { overflow: 'hidden', borderRadius: 10, marginHorizontal: -4 },
  behind: { ...StyleSheet.absoluteFill, backgroundColor: C.red, alignItems: 'flex-end', justifyContent: 'center' },
  delete: { width: OPEN, height: '100%', alignItems: 'center', justifyContent: 'center' },
  deleteText: { color: '#fff', fontSize: 15, fontWeight: '700' },
});
