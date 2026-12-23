import { Ionicons } from '@expo/vector-icons';
import React, { useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { tap } from '../haptics';
import { C } from '../theme';

export type DropdownOption = { key: string; label: string; sub?: string; icon?: React.ReactNode };

/**
 * A small labelled box ("MUSCLE · Shoulders ▾") that opens a list right under it. The chosen
 * option has a ✓. Used for the muscle, equipment and exercise pickers.
 */
export default function Dropdown({ label, value, options, selected, onSelect, flex = 1 }: { label: string; value: string; options: DropdownOption[]; selected: string; onSelect: (key: string) => void; flex?: number }) {
  const ref = useRef<React.ComponentRef<typeof View>>(null);
  const [at, setAt] = useState<{ x: number; y: number; w: number } | null>(null);
  const { width, height } = useWindowDimensions();

  const open = () => {
    tap();
    ref.current?.measureInWindow((x, y, w, h) => setAt({ x, y: y + h + 6, w }));
  };
  const pick = (k: string) => {
    tap();
    setAt(null);
    onSelect(k);
  };

  const menuW = Math.max(at?.w ?? 0, 220);
  const left = at ? Math.min(at.x, width - menuW - 12) : 0;
  const maxH = at ? Math.max(200, height - at.y - 40) : 300;

  return (
    <View style={{ flex }}>
      <Pressable ref={ref} onPress={open} accessibilityRole="button" accessibilityLabel={`${label}: ${value}. Change`} style={{ backgroundColor: '#262C36', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: '#6B7482', fontSize: 10.5, fontWeight: '800', letterSpacing: 0.6 }}>{label.toUpperCase()}</Text>
          <Text style={{ color: C.text, fontSize: 15, fontWeight: '700' }} numberOfLines={1}>
            {value}
          </Text>
        </View>
        <Ionicons name="chevron-down" size={16} color={C.sub} />
      </Pressable>
      <Modal visible={!!at} transparent animationType="fade" onRequestClose={() => setAt(null)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' }} onPress={() => setAt(null)} accessibilityLabel="Close menu">
          {at ? (
            <View style={{ position: 'absolute', top: at.y, left, width: menuW, maxHeight: maxH, backgroundColor: '#2A2F38', borderRadius: 14, overflow: 'hidden', shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 16, shadowOffset: { width: 0, height: 8 } }}>
              <ScrollView bounces={false}>
                {options.map((o, i) => {
                  const on = o.key === selected;
                  return (
                    <Pressable
                      key={o.key}
                      onPress={() => pick(o.key)}
                      accessibilityRole="menuitem"
                      accessibilityState={{ selected: on }}
                      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 11, backgroundColor: pressed ? '#343A45' : 'transparent', borderTopWidth: i ? 0.5 : 0, borderTopColor: '#3A404B' })}
                    >
                      {o.icon}
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: C.text, fontSize: 15, fontWeight: on ? '700' : '500' }} numberOfLines={1}>
                          {o.label}
                        </Text>
                        {o.sub ? <Text style={{ color: C.sub, fontSize: 12 }}>{o.sub}</Text> : null}
                      </View>
                      {on ? <Ionicons name="checkmark" size={18} color={C.blue} /> : null}
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          ) : null}
        </Pressable>
      </Modal>
    </View>
  );
}
