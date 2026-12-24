import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Text, View } from 'react-native';
import { SKIP_LABEL } from '../logic';
import { C } from '../theme';
import type { Skip, SkippedExercise } from '../types';
import { s as ui } from './ui';

/** "Sore" as a small orange tag. */
export function ReasonTag({ reason }: { reason?: Skip['reason'] }) {
  if (!reason) return null;
  return (
    <Text style={{ color: C.orange, backgroundColor: C.orangeDeep, fontSize: 12, fontWeight: '700', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3, overflow: 'hidden' }}>
      {SKIP_LABEL[reason]}
    </Text>
  );
}

/** Under a partly done exercise: "2 of 3 sets · rest skipped" and its note. */
export function PartialLine({ skip, done }: { skip: Skip; done: number }) {
  return (
    <Text style={[ui.rowSub, { color: C.faint }]} numberOfLines={2}>
      {done} of {skip.planned} sets · rest skipped{skip.note ? ` · “${skip.note}”` : ''}
    </Text>
  );
}

/** A row for an exercise skipped with nothing done: dimmed, with its reason and note. */
export default function SkippedRow({ item, name }: { item: SkippedExercise; name: string }) {
  return (
    <View style={ui.row} accessible accessibilityLabel={`${name} skipped${item.reason ? `, ${SKIP_LABEL[item.reason]}` : ''}${item.note ? `. ${item.note}` : ''}`}>
      <View style={{ width: 32, height: 32, borderRadius: 9, backgroundColor: C.line, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="play-skip-forward" size={16} color={C.sub} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[ui.rowText, { color: C.sub }]}>{name}</Text>
        <Text style={ui.rowSub} numberOfLines={2}>
          {item.note ? `Skipped · “${item.note}”` : 'Skipped · stays in your routine'}
        </Text>
      </View>
      <ReasonTag reason={item.reason} />
    </View>
  );
}
