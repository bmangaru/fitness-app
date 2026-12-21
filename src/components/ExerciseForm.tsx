import React from 'react';
import { Switch, Text, View } from 'react-native';
import { CARDIO_MACHINES, defaultTrack, EQUIPMENT, EQUIPMENT_ORDER, GROUP_MUSCLES, levelLabel, MUSCLES } from '../library';
import { C, GROUPS } from '../theme';
import type { Equipment, Muscle, Track } from '../types';
import MuscleBadge from './MuscleIcon';
import { Card, Chip, Divider, Field, SectionLabel, s as ui } from './ui';

export type FormValue = { name: string; muscle: Muscle; equipment: Equipment; track?: Track };

/**
 * Name, muscle (grouped under Push / Pull / Legs / Core / Cardio) and equipment. For cardio,
 * the machine and what to log. Used to add and edit exercises.
 */
export default function ExerciseForm({ value, onChange, autoFocus }: { value: FormValue; onChange: (patch: Partial<FormValue>) => void; autoFocus?: boolean }) {
  const cardio = value.muscle === 'cardio';
  const track = value.track ?? defaultTrack(value.equipment);

  const pickMuscle = (m: Muscle) => {
    if (m === 'cardio' && !cardio) onChange({ muscle: m, equipment: 'treadmill', track: defaultTrack('treadmill') });
    else if (m !== 'cardio' && cardio) onChange({ muscle: m, equipment: 'machine', track: undefined });
    else onChange({ muscle: m });
  };

  return (
    <View style={{ gap: 20 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 12 }}>
        <MuscleBadge muscle={value.muscle} size={48} />
        <View style={{ flex: 1 }}>
          <Field label="Name" value={value.name} onChangeText={(t) => onChange({ name: t })} placeholder={cardio ? 'Stair Climber' : 'Incline Hammer Press'} autoFocus={autoFocus} autoCorrect={false} />
        </View>
      </View>

      <View style={{ gap: 12 }}>
        <SectionLabel>Muscle</SectionLabel>
        {GROUP_MUSCLES.map(({ group, muscles }) => (
          <View key={group} style={{ gap: 6 }}>
            <Text style={{ color: GROUPS[group].color, fontSize: 12, fontWeight: '700', letterSpacing: 0.6, marginLeft: 4 }}>{GROUPS[group].label.toUpperCase()}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {muscles.map((m) => (
                <Chip key={m} label={MUSCLES[m].label} selected={value.muscle === m} onPress={() => pickMuscle(m)} />
              ))}
            </View>
          </View>
        ))}
      </View>

      {cardio ? (
        <>
          <View style={{ gap: 8 }}>
            <SectionLabel>Machine</SectionLabel>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {CARDIO_MACHINES.map((e) => (
                <Chip key={e} label={EQUIPMENT[e]} selected={value.equipment === e} onPress={() => onChange({ equipment: e, track: defaultTrack(e) })} />
              ))}
            </View>
          </View>
          <View style={{ gap: 8 }}>
            <SectionLabel>What to log</SectionLabel>
            <Card>
              <View style={ui.row}>
                <Text style={[ui.rowText, { flex: 1 }]}>Time</Text>
                <Text style={ui.rowSub}>Always</Text>
              </View>
              {(
                [
                  ['distance', 'Distance (mi)'],
                  ['level', levelLabel(value.equipment)],
                  ['calories', 'Calories'],
                ] as const
              ).map(([key, label]) => (
                <View key={key}>
                  <Divider />
                  <View style={ui.row}>
                    <Text style={[ui.rowText, { flex: 1 }]}>{label}</Text>
                    <Switch value={track[key]} onValueChange={(v) => onChange({ track: { ...track, [key]: v } })} trackColor={{ true: C.blue, false: C.line }} />
                  </View>
                </View>
              ))}
            </Card>
            <Text style={[ui.rowSub, { marginHorizontal: 4 }]}>Picking a machine sets these for you. A stair climber has no distance.</Text>
          </View>
        </>
      ) : (
        <View style={{ gap: 8 }}>
          <SectionLabel>Equipment</SectionLabel>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {EQUIPMENT_ORDER.map((e) => (
              <Chip key={e} label={EQUIPMENT[e]} selected={value.equipment === e} onPress={() => onChange({ equipment: e })} />
            ))}
          </View>
        </View>
      )}
      <Text style={{ color: C.sub, fontSize: 13, marginHorizontal: 4 }}>The muscle sets the icon and colour, and where it shows in the filters.</Text>
    </View>
  );
}
