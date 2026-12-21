import { Ionicons } from '@expo/vector-icons';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import * as Updates from 'expo-updates';
import React, { useEffect, useState } from 'react';
import { AppState, Linking, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Nav } from '../../App';
import MuscleBadge from '../components/MuscleIcon';
import { Card, Chip, Divider, SectionLabel, TopBar, s as ui } from '../components/ui';
import { clock } from '../logic';
import { setWeeklyGoal } from '../progress';
import { allowNotifications } from '../rest';
import { useData } from '../store';
import { exerciseSub, MUSCLE_ORDER } from '../library';
import { C } from '../theme';

const REST_CHOICES = [60, 90, 120, 150, 180];

const DAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const timeLabel = (minute: number) => {
  const h = Math.floor(minute / 60);
  return `${h % 12 || 12}:${String(minute % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};

function ToggleRow({ icon, color, title, sub, value, onChange }: { icon: string; color: string; title: string; sub: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={ui.row}>
      <Ionicons name={icon as any} size={22} color={color} />
      <View style={{ flex: 1 }}>
        <Text style={ui.rowText}>{title}</Text>
        <Text style={ui.rowSub}>{sub}</Text>
      </View>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: C.blue, false: C.line }} />
    </View>
  );
}

export default function SetupScreen({ nav }: { nav: Nav }) {
  const { data, update } = useData();
  const setSetting = (patch: Partial<typeof data.settings>) => {
    // Turning an alert on is the moment to ask for notifications, once.
    if (Object.values(patch).some((v) => v === true || (typeof v === 'object' && (v as any)?.on))) allowNotifications();
    update((d) => ({ ...d, settings: { ...d.settings, ...patch } }));
  };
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
          <SectionLabel>Weekly goal</SectionLabel>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {[1, 2, 3, 4, 5, 6, 7].map((n) => (
              <Chip key={n} label={String(n)} selected={data.settings.weeklyGoal === n} onPress={() => update((d) => ({ ...d, settings: setWeeklyGoal(d.settings, n) }))} />
            ))}
          </View>
          <Text style={[ui.rowSub, { marginHorizontal: 4 }]}>Workouts a week. Meeting it fills the ring and keeps your streak. Past weeks keep the goal they had.</Text>
        </View>

        <View style={{ gap: 8 }}>
          <SectionLabel>Alerts</SectionLabel>
          <Card>
            <ToggleRow
              icon="flame-outline"
              color={C.orange}
              title="Streak saver"
              sub="A nudge near the end of the week if you're short of your goal"
              value={data.settings.streakSaver}
              onChange={(v) => setSetting({ streakSaver: v })}
            />
            <Divider />
            <ToggleRow
              icon="ribbon-outline"
              color={C.purple}
              title="Monthly medal"
              sub="On the 1st, and 3 days before the month ends"
              value={data.settings.monthlyAlerts}
              onChange={(v) => setSetting({ monthlyAlerts: v })}
            />
            <Divider />
            <ToggleRow
              icon="alarm-outline"
              color={C.blue}
              title="Workout reminder"
              sub="Skipped on days you've already worked out"
              value={data.settings.reminder.on}
              onChange={(v) => setSetting({ reminder: { ...data.settings.reminder, on: v } })}
            />
            {data.settings.reminder.on ? (
              <View style={{ paddingHorizontal: 16, paddingBottom: 14, gap: 12 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  {DAYS.map((label, i) => {
                    const on = data.settings.reminder.days.includes(i);
                    return (
                      <Pressable
                        key={i}
                        onPress={() => setSetting({ reminder: { ...data.settings.reminder, days: on ? data.settings.reminder.days.filter((x) => x !== i) : [...data.settings.reminder.days, i] } })}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: on }}
                        accessibilityLabel={DAY_NAMES[i]}
                        style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? C.blue : C.line }}
                      >
                        <Text style={{ color: on ? C.bg : C.text, fontWeight: '700' }}>{label}</Text>
                      </Pressable>
                    );
                  })}
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 16 }}>
                  <Pressable onPress={() => setSetting({ reminder: { ...data.settings.reminder, minute: (data.settings.reminder.minute + 1410) % 1440 } })} hitSlop={8} accessibilityLabel="30 minutes earlier">
                    <Ionicons name="chevron-back" size={22} color={C.text} />
                  </Pressable>
                  <Text style={{ color: C.text, fontSize: 18, fontWeight: '700', minWidth: 90, textAlign: 'center' }}>{timeLabel(data.settings.reminder.minute)}</Text>
                  <Pressable onPress={() => setSetting({ reminder: { ...data.settings.reminder, minute: (data.settings.reminder.minute + 30) % 1440 } })} hitSlop={8} accessibilityLabel="30 minutes later">
                    <Ionicons name="chevron-forward" size={22} color={C.text} />
                  </Pressable>
                </View>
              </View>
            ) : null}
          </Card>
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
            {MUSCLE_ORDER.flatMap((m) => data.exercises.filter((e) => e.muscle === m).sort((a, b) => a.name.localeCompare(b.name))).map((e, i) => (
              <View key={e.id}>
                {i > 0 ? <Divider /> : null}
                <Pressable onPress={() => nav.open({ name: 'exercise', id: e.id })} style={ui.row}>
                  <MuscleBadge muscle={e.muscle} />
                  <View style={{ flex: 1 }}>
                    <Text style={ui.rowText}>{e.name}</Text>
                    <Text style={ui.rowSub} numberOfLines={1}>
                      {[exerciseSub(e), e.restSec != null ? `rest ${e.restSec ? clock(e.restSec) : 'off'}` : null, e.cue || null].filter(Boolean).join(' · ')}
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
          Lift {Constants.expoConfig?.version ?? '1.0.0'}
          {Constants.platform?.ios?.buildNumber ? ` (${Constants.platform.ios.buildNumber})` : ''}
          {Updates.updateId ? ` · update ${Updates.updateId.slice(0, 8)}` : ''}
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}
