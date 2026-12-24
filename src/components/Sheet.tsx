import React, { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { clamp, MOTION, settleDuration, settlesOpen, timing } from '../motion';
import { C } from '../theme';

/**
 * A bottom sheet: rises from the bottom over a dimmed screen, and closes by tapping outside,
 * pulling it down (1:1 with your finger, gliding the rest of the way), or Back.
 */
export default function Sheet({ visible, onClose, onHidden, children }: { visible: boolean; onClose: () => void; /** Called once it's fully gone, so another sheet or page can open safely. */ onHidden?: () => void; children: React.ReactNode }) {
  const [mounted, setMounted] = useState(visible);
  // iOS can't show a new pop-up while one is still closing: tell the caller when this one is gone.
  const wasMounted = useRef(mounted);
  useEffect(() => {
    if (wasMounted.current && !mounted) onHidden?.();
    wasMounted.current = mounted;
  }, [mounted]); // eslint-disable-line react-hooks/exhaustive-deps
  const [h, setH] = useState(600);
  // 0 = fully open, 1 = fully closed.
  const off = useSharedValue(1);
  const start = useSharedValue(0);

  useEffect(() => {
    if (visible) setMounted(true);
    else if (mounted)
      off.value = withTiming(1, timing(MOTION.base), (done) => {
        if (done) scheduleOnRN(setMounted, false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const opened = () => {
    off.value = 1;
    off.value = withTiming(0, timing(MOTION.base));
  };

  const drag = Gesture.Pan()
    // Pull from the handle and title area; the list below keeps its own scrolling.
    .hitSlop({ top: 0, height: 96 })
    .activeOffsetY(10)
    .failOffsetX([-14, 14])
    .onBegin(() => {
      start.value = off.value;
    })
    .onUpdate((e) => {
      off.value = clamp(start.value + e.translationY / h, 0, 1);
    })
    .onEnd((e) => {
      const stay = settlesOpen(1 - off.value, -e.velocityY);
      const target = stay ? 0 : 1;
      off.value = withTiming(target, timing(settleDuration((target - off.value) * h, e.velocityY)), (done) => {
        if (done && !stay) scheduleOnRN(onClose);
      });
    });

  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: off.value * h }] }));
  const dimStyle = useAnimatedStyle(() => ({ opacity: 1 - off.value }));

  if (!mounted) return null;
  return (
    <Modal visible transparent animationType="none" onShow={opened} onRequestClose={onClose} statusBarTranslucent>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.55)' }, dimStyle]}>
          <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel="Close" />
        </Animated.View>
        <View style={{ flex: 1 }} pointerEvents="box-none" />
        <GestureDetector gesture={drag}>
          <Animated.View style={[st.sheet, sheetStyle]} onLayout={(e) => setH(Math.max(1, e.nativeEvent.layout.height))}>
            <View style={st.handleRow}>
              <View style={st.handle} />
            </View>
            {children}
          </Animated.View>
        </GestureDetector>
      </GestureHandlerRootView>
    </Modal>
  );
}

const st = StyleSheet.create({
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, maxHeight: '85%', backgroundColor: C.card, borderTopLeftRadius: 20, borderTopRightRadius: 20 },
  handleRow: { alignItems: 'center', paddingTop: 8 },
  handle: { width: 36, height: 5, borderRadius: 3, backgroundColor: C.line },
});
