import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Nav } from '../../App';
import { SectionLabel, TopBar } from '../components/ui';
import * as haptic from '../haptics';
import { ago, fmt, startWorkout } from '../logic';
import { firstSets } from '../plan';
import { outdoorPoints } from '../ride';
import { useData } from '../store';
import { C } from '../theme';
import type { Equipment, Exercise, OutdoorKind } from '../types';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

const MACHINE_ICON: Partial<Record<Equipment, IconName>> = {
  treadmill: 'speedometer-outline',
  bike: 'bicycle-outline',
  elliptical: 'infinite-outline',
  stairs: 'trending-up-outline',
  rowing: 'boat-outline',
};

/** What a machine logs, in a few words: "Time, miles, level". */
function tracks(e: Exercise) {
  const t = e.track ?? { distance: false, level: false, calories: false };
  const parts = ['Time'];
  if (t.distance) parts.push(e.equipment === 'rowing' ? 'meters' : 'miles');
  if (t.level) parts.push('level');
  if (t.calories && parts.length < 3) parts.push('calories');
  return parts.join(', ');
}

/**
 * Cardio: outdoors (Ride or Walk, tracked with GPS) or a machine indoors (treadmill, elliptical,
 * seated bike…), which starts a cardio workout right away, logged the way Lift always has.
 */
export default function CardioScreen({ nav }: { nav: Nav }) {
  const { data, update } = useData();
  const machines = data.exercises.filter((e) => e.muscle === 'cardio' && e.equipment !== 'outdoors');

  const lastOf = (k: OutdoorKind) => {
    const pts = outdoorPoints(data.workouts, k);
    const l = pts[pts.length - 1];
    return l ? `Last: ${fmt(l.o.miles)} mi · ${ago(l.at)}` : 'Not done yet';
  };

  const startMachine = (e: Exercise) => {
    if (data.active) {
      Alert.alert('A workout is already going', 'Finish or cancel it before starting another.', [
        { text: 'OK', style: 'cancel' },
        { text: 'Open it', onPress: () => nav.replace({ name: 'active' }) },
      ]);
      return;
    }
    haptic.tap();
    update((d) => ({ ...d, active: startWorkout(d, e.name, null, [e.id], Date.now(), (id) => firstSets(d, id)), rest: null }));
    nav.replace({ name: 'active' });
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top', 'bottom']}>
      <TopBar onBack={() => nav.back()} title="Cardio" />
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 0, gap: 12 }}>
        <SectionLabel>Outdoor · tracked with GPS</SectionLabel>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {(['ride', 'walk'] as OutdoorKind[]).map((k) => (
            <Tile key={k} big icon={k === 'walk' ? 'walk' : 'bicycle'} color="#4ADE80" deep={C.greenDeep} title={k === 'walk' ? 'Walk' : 'Ride'} sub={lastOf(k)} onPress={() => nav.replace({ name: 'ride', kind: k })} />
          ))}
        </View>

        <SectionLabel>Indoor · machines</SectionLabel>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {machines.map((e) => (
            <View key={e.id} style={{ width: '31.5%' }}>
              <Tile icon={MACHINE_ICON[e.equipment] ?? 'fitness-outline'} color={C.blue} deep={C.blueDeep} title={e.id === 'bike' ? 'Seated bike' : e.name} sub={tracks(e)} onPress={() => startMachine(e)} />
            </View>
          ))}
          <Pressable
            onPress={() => nav.open({ name: 'exercise', id: null })}
            accessibilityRole="button"
            accessibilityLabel="Add another machine"
            style={{ width: '31.5%', minHeight: 110, borderRadius: 16, borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#3A424E', alignItems: 'center', justifyContent: 'center', gap: 6 }}
          >
            <Ionicons name="add" size={20} color={C.sub} />
            <Text style={{ color: C.sub, fontSize: 13, fontWeight: '600' }}>Other</Text>
          </Pressable>
        </View>
        <Text style={{ color: C.sub, fontSize: 12.5, lineHeight: 17, marginHorizontal: 4 }}>A machine starts a cardio workout right away: time, distance, level and rounds, like always.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function Tile({ icon, color, deep, title, sub, onPress, big = false }: { icon: IconName; color: string; deep: string; title: string; sub: string; onPress: () => void; big?: boolean }) {
  return (
    <Pressable
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${sub}`}
      style={({ pressed }) => ({ flex: 1, minHeight: big ? 130 : 110, gap: 8, padding: big ? 16 : 12, borderRadius: 16, backgroundColor: pressed ? '#20262F' : C.card })}
    >
      <View style={{ width: big ? 44 : 36, height: big ? 44 : 36, borderRadius: 12, backgroundColor: deep, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icon} size={big ? 26 : 20} color={color} />
      </View>
      <Text style={{ color: C.text, fontSize: big ? 17 : 15, fontWeight: '700' }} numberOfLines={1} adjustsFontSizeToFit>
        {title}
      </Text>
      <Text style={{ color: C.sub, fontSize: 12, lineHeight: 15 }} numberOfLines={2}>
        {sub}
      </Text>
    </Pressable>
  );
}
