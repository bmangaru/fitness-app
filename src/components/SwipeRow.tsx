import React, { useMemo, useRef } from 'react';
import { Animated, PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';
import { C } from '../theme';

const OPEN = 88; // how far a short swipe opens, showing the Delete button

/**
 * Swipe left to delete. A long swipe deletes straight away; a short one stops with Delete
 * showing, to tap. Made with React Native's own gestures, so no new native code.
 */
export default function SwipeRow({
  children,
  onDelete,
  onSwipe,
  background = C.card,
}: {
  children: React.ReactNode;
  onDelete: () => void;
  /** true while a finger is swiping (the page shouldn't scroll then). */
  onSwipe?: (active: boolean) => void;
  background?: string;
}) {
  const x = useRef(new Animated.Value(0)).current;
  const width = useRef(300);
  const base = useRef(0); // 0 closed, -OPEN open

  const settle = (to: number, then?: () => void) => {
    base.current = to;
    Animated.spring(x, { toValue: to, useNativeDriver: true, bounciness: 0, speed: 20 }).start(then);
  };

  const remove = () =>
    Animated.timing(x, { toValue: -width.current, duration: 160, useNativeDriver: true }).start(() => {
      onDelete();
      base.current = 0;
      x.setValue(0);
    });

  const pan = useMemo(
    () =>
      PanResponder.create({
        // Only a mostly-sideways drag counts, so scrolling up and down still works.
        onMoveShouldSetPanResponderCapture: (_, g) => Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
        onPanResponderGrant: () => onSwipe?.(true),
        onPanResponderMove: (_, g) => x.setValue(Math.min(0, base.current + g.dx)),
        onPanResponderTerminationRequest: () => false,
        onPanResponderRelease: (_, g) => {
          onSwipe?.(false);
          const pos = base.current + g.dx;
          if (pos < -width.current * 0.55 || (g.vx < -1.5 && pos < -OPEN)) remove();
          else if (pos < -OPEN / 2) settle(-OPEN);
          else settle(0);
        },
        onPanResponderTerminate: () => {
          onSwipe?.(false);
          settle(0);
        },
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  return (
    <View style={st.wrap} onLayout={(e) => (width.current = e.nativeEvent.layout.width)}>
      <View style={st.behind}>
        <Pressable onPress={remove} style={st.delete} accessibilityRole="button" accessibilityLabel="Delete set">
          <Text style={st.deleteText}>Delete</Text>
        </Pressable>
      </View>
      <Animated.View style={{ transform: [{ translateX: x }], backgroundColor: background }} {...pan.panHandlers}>
        {children}
      </Animated.View>
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { overflow: 'hidden', borderRadius: 10, marginHorizontal: -4 },
  behind: { ...StyleSheet.absoluteFill, backgroundColor: C.red, alignItems: 'flex-end', justifyContent: 'center' },
  delete: { width: OPEN, height: '100%', alignItems: 'center', justifyContent: 'center' },
  deleteText: { color: '#fff', fontSize: 15, fontWeight: '700' },
});
