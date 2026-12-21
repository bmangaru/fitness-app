import React from 'react';
import { Text, View } from 'react-native';
import { EQUIPMENT, EQUIPMENT_ORDER, GROUP_MUSCLES, MUSCLES } from '../library';
import { C, GROUPS } from '../theme';
import type { Equipment, Muscle } from '../types';
import { Chip, Field, SectionLabel } from './ui';
import MuscleBadge from './MuscleIcon';

/** Name, muscle (grouped under Push / Pull / Legs / Core) and equipment. Used to add and edit exercises. */
export default function ExerciseForm({
  name,
  muscle,
  equipment,
  onChange,
  autoFocus,
}: {
  name: string;
  muscle: Muscle;
  equipment: Equipment;
  onChange: (patch: { name?: string; muscle?: Muscle; equipment?: Equipment }) => void;
  autoFocus?: boolean;
}) {
  return (
    <View style={{ gap: 20 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 12 }}>
        <MuscleBadge muscle={muscle} size={48} />
        <View style={{ flex: 1 }}>
          <Field label="Name" value={name} onChangeText={(t) => onChange({ name: t })} placeholder="Incline Hammer Press" autoFocus={autoFocus} autoCorrect={false} />
        </View>
      </View>

      <View style={{ gap: 12 }}>
        <SectionLabel>Muscle</SectionLabel>
        {GROUP_MUSCLES.map(({ group, muscles }) => (
          <View key={group} style={{ gap: 6 }}>
            <Text style={{ color: GROUPS[group].color, fontSize: 12, fontWeight: '700', letterSpacing: 0.6, marginLeft: 4 }}>{GROUPS[group].label.toUpperCase()}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {muscles.map((m) => (
                <Chip key={m} label={MUSCLES[m].label} selected={muscle === m} onPress={() => onChange({ muscle: m })} />
              ))}
            </View>
          </View>
        ))}
      </View>

      <View style={{ gap: 8 }}>
        <SectionLabel>Equipment</SectionLabel>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {EQUIPMENT_ORDER.map((e) => (
            <Chip key={e} label={EQUIPMENT[e]} selected={equipment === e} onPress={() => onChange({ equipment: e })} />
          ))}
        </View>
      </View>
      <Text style={{ color: C.sub, fontSize: 13, marginHorizontal: 4 }}>The muscle sets the icon and colour, and where it shows in the filters.</Text>
    </View>
  );
}
