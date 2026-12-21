import { Ionicons } from '@expo/vector-icons';
import * as Notifications from 'expo-notifications';
import * as Updates from 'expo-updates';
import React, { useEffect, useState } from 'react';
import { AppState, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Nav } from '../../App';
import { Card, Chip, Divider, GroupBadge, SectionLabel, TopBar, s as ui } from '../components/ui';
import { clock } from '../logic';
import { useData } from '../store';
import { C, GROUPS } from '../theme';
import type { Group } from '../types';

const REST_CHOICES = [60, 90, 120, 150, 180];
const ORDER: Group[] = ['push', 'pull', 'legs', 'core', 'other'];

export default function SetupScreen({ nav }: { nav: Nav }) {
  const { data, update } = useData();
  const [notif, setNotif] = useState<'on' | 'off' | 'ask' | null>(null);

  // Whether rest alerts can show. Re-checked when you come back from Settings.
  useEffect(() => {
    const check = () =>
      Notifications.getPermissionsAsync()
        .then((p) => setNotif(p.granted ? 'on' : p.canAskAgain ? 'ask' : 'off'))
        .catch(() => setNotif(null));
    check();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && check());
    return () => sub.remove();
  }, []);

  const turnOnAlerts = async () => {
    if (notif === 'ask') {
      const r = await Notifications.requestPermissionsAsync().catch(() => null);
      setNotif(r?.granted ? 'on' : 'off');
    } else Linking.openSettings();
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <TopBar onBack={() => nav.back()} title="Setup" />
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 4, paddingBottom: 40, gap: 20 }}>
        <View style={{ gap: 8 }}>
          <SectionLabel>Rest timer</SectionLabel>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {REST_CHOICES.map((sec) => (
              <Chip key={sec} label={clock(sec)} selected={data.settings.restSec === sec} onPress={() => update((d) => ({ ...d, settings: { ...d.settings, restSec: sec } }))} />
            ))}
          </View>
          <Text style={[ui.rowSub, { marginHorizontal: 4 }]}>Starts when you tick a set. Any exercise can have its own time.</Text>
          {notif && notif !== 'on' ? (
            <Pressable onPress={turnOnAlerts} style={{ flexDirection: 'row', gap: 10, padding: 14, borderRadius: 14, backgroundColor: C.orangeDeep, alignItems: 'center' }}>
              <Ionicons name="notifications-off-outline" size={20} color={C.orange} />
              <Text style={{ color: C.text, fontSize: 14, flex: 1 }}>Rest alerts are off, so you won't hear when rest is up with the phone locked.</Text>
              <Text style={{ color: C.blue, fontSize: 14, fontWeight: '700' }}>{notif === 'ask' ? 'Turn on' : 'Settings ›'}</Text>
            </Pressable>
          ) : null}
        </View>

        <View style={{ gap: 8 }}>
          <SectionLabel>Routines</SectionLabel>
          <Card>
            {data.routines.map((r, i) => (
              <View key={r.id}>
                {i > 0 ? <Divider /> : null}
                <Pressable onPress={() => nav.open({ name: 'routine', id: r.id })} style={ui.row}>
                  <View style={{ flex: 1 }}>
                    <Text style={ui.rowText}>{r.name}</Text>
                    <Text style={ui.rowSub}>
                      {r.exerciseIds.length} exercise{r.exerciseIds.length === 1 ? '' : 's'}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={C.sub} />
                </Pressable>
              </View>
            ))}
            {data.routines.length ? <Divider /> : null}
            <Pressable onPress={() => nav.open({ name: 'routine', id: null })} style={ui.row}>
              <Ionicons name="add-circle-outline" size={22} color={C.blue} />
              <Text style={[ui.rowText, { color: C.blue }]}>New routine</Text>
            </Pressable>
          </Card>
        </View>

        <View style={{ gap: 8 }}>
          <SectionLabel>Exercises</SectionLabel>
          <Card>
            {ORDER.flatMap((g) => data.exercises.filter((e) => e.group === g)).map((e, i) => (
              <View key={e.id}>
                {i > 0 ? <Divider /> : null}
                <Pressable onPress={() => nav.open({ name: 'exercise', id: e.id })} style={ui.row}>
                  <GroupBadge group={e.group} />
                  <View style={{ flex: 1 }}>
                    <Text style={ui.rowText}>{e.name}</Text>
                    <Text style={ui.rowSub} numberOfLines={1}>
                      {[GROUPS[e.group].label, e.restSec != null ? `rest ${e.restSec ? clock(e.restSec) : 'off'}` : null, e.cue || null].filter(Boolean).join(' · ')}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={C.sub} />
                </Pressable>
              </View>
            ))}
            <Divider />
            <Pressable onPress={() => nav.open({ name: 'exercise', id: null })} style={ui.row}>
              <Ionicons name="add-circle-outline" size={22} color={C.blue} />
              <Text style={[ui.rowText, { color: C.blue }]}>New exercise</Text>
            </Pressable>
          </Card>
        </View>

        <View style={{ gap: 8 }}>
          <SectionLabel>Music</SectionLabel>
          <Card>
            <Pressable onPress={() => nav.open({ name: 'music' })} style={ui.row}>
              <Ionicons name="musical-notes" size={22} color={C.purple} />
              <View style={{ flex: 1 }}>
                <Text style={ui.rowText}>Playlist: {data.settings.playlistName}</Text>
                <Text style={ui.rowSub}>Shared no-repeat shuffle with Commute</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={C.sub} />
            </Pressable>
          </Card>
        </View>

        <Text style={[ui.rowSub, { textAlign: 'center' }]}>
          Lift 1.0{Updates.updateId ? ` · update ${Updates.updateId.slice(0, 8)}` : ''}
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}
