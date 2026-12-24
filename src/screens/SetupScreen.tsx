import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { File, Paths } from 'expo-file-system';
import * as Notifications from 'expo-notifications';
import * as Sharing from 'expo-sharing';
import * as Updates from 'expo-updates';
import React, { useEffect, useState } from 'react';
import { ActionSheetIOS, Alert, AppState, Linking, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Nav } from '../../App';
import { icloud, liveRestStatus, LiveStatus, pushStatus } from '../../modules/lift-rest';
import { loadFromIcloud } from '../icloudBackup';
import { lastPush, looksLikeKey } from '../push';
import { beginRest } from '../rest';
import { Group, Row } from '../components/SettingsList';
import { TopBar } from '../components/ui';
import { askWeight } from './RideScreen';
import * as haptic from '../haptics';
import { backupName, makeBackup, readBackup } from '../backup';
import { ago, clock, dayLabel } from '../logic';
import { setWeeklyGoal } from '../progress';
import { useData } from '../store';
import { C } from '../theme';

const REST_CHOICES = [60, 90, 120, 150, 180, 240];
const GOALS = [1, 2, 3, 4, 5, 6, 7];

/** Pick one of a few choices from a sheet at the bottom. */
function choose(title: string, message: string, labels: string[], onPick: (i: number) => void) {
  ActionSheetIOS.showActionSheetWithOptions(
    { title, message, options: [...labels, 'Cancel'], cancelButtonIndex: labels.length, userInterfaceStyle: 'dark' },
    (i) => {
      if (i < labels.length) {
        haptic.tap();
        onPick(i);
      }
    },
  );
}

/** Setup: one short screen. Long lists (routines, exercises) and the sheet have pages of their own. */
export default function SetupScreen({ nav }: { nav: Nav }) {
  const { data, update } = useData();
  const s = data.settings;
  const [notif, setNotif] = useState<'on' | 'off' | 'ask' | null>(null);
  const [live, setLive] = useState<LiveStatus | null>(() => liveRestStatus());
  const [testing, setTesting] = useState(false);
  const [pushLine, setPushLine] = useState('');

  const refreshPush = async () => {
    if (!data.settings.pushKey) return setPushLine('');
    const local = pushStatus();
    const server = await lastPush(data.settings.pushKey, data.settings.pushDevice);
    setPushLine(`${local?.sent ? `${local.sent} · ` : ''}Last push: ${server}`);
  };
  useEffect(() => {
    refreshPush();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.settings.pushKey]);

  const setPushKey = () => {
    const save = (k: string) => {
      const key = k.trim();
      if (key && !looksLikeKey(key)) return Alert.alert('That doesn’t look like the key', 'Paste the whole code from lift-push-key.txt (letters a–f and numbers).');
      haptic.success();
      update((d) => ({ ...d, settings: { ...d.settings, pushKey: key } }));
    };
    const ask = () => Alert.prompt('Push server key', 'Paste Lift’s key from lift-push-key.txt.', save, 'secure-text', '');
    if (!data.settings.pushKey) return ask();
    ActionSheetIOS.showActionSheetWithOptions(
      { title: 'Push server', options: ['Change key', 'Turn off', 'Cancel'], destructiveButtonIndex: 1, cancelButtonIndex: 2, userInterfaceStyle: 'dark' },
      (i) => {
        if (i === 0) ask();
        if (i === 1) save('');
      },
    );
  };

  // The Lock Screen card's last start, re-read when you come back to Lift.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => st === 'active' && setLive(liveRestStatus()));
    return () => sub.remove();
  }, []);

  const testCard = async () => {
    if (data.active) return Alert.alert('Finish your workout first', 'The test would replace your rest timer.');
    haptic.tap();
    setTesting(true);
    await beginRest(Date.now() + 20_000, 20, {
      title: 'Test card',
      subtitle: 'Lock your phone and watch it reach 0:00',
      overTitle: 'Test over',
      overSub: data.settings.pushKey ? 'Turned green by the push server' : 'The Lock Screen card works',
      target: '',
      last: '',
      ask: '',
      askId: '',
      answer: '',
      lines: { easy: '', right: '', pushed: '', much: '' },
      body: 'Test card: rest over',
    });
    setTimeout(() => {
      setLive(liveRestStatus());
      setTesting(false);
    }, 1200);
    setTimeout(refreshPush, 25_000);
  };

  // Whether rest alerts can show. Re-checked when you come back from Settings.
  useEffect(() => {
    const check = () =>
      Notifications.getPermissionsAsync()
        .then((p) => setNotif(p.granted ? 'on' : p.canAskAgain ? 'ask' : 'off'))
        .catch(() => setNotif(null));
    check();
    const sub = AppState.addEventListener('change', (st) => st === 'active' && check());
    return () => sub.remove();
  }, []);

  const turnOnAlerts = async () => {
    if (notif === 'ask') {
      const r = await Notifications.requestPermissionsAsync().catch(() => null);
      setNotif(r?.granted ? 'on' : 'off');
    } else Linking.openSettings();
  };

  // ---------------- Backup ----------------

  const saveBackup = async () => {
    haptic.tap();
    try {
      const file = new File(Paths.cache, backupName());
      if (file.exists) file.delete();
      file.create();
      await file.write(makeBackup(data));
      if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing isn’t available on this phone.');
      // The share sheet's "Save to Files" puts it in iCloud Drive.
      await Sharing.shareAsync(file.uri, { mimeType: 'application/json', UTI: 'public.json', dialogTitle: 'Save your Lift backup' });
      update((d) => ({ ...d, settings: { ...d.settings, lastBackupAt: Date.now() } }));
    } catch (e: any) {
      haptic.warn();
      Alert.alert('Couldn’t save the backup', e?.message ?? 'Try again.');
    }
  };

  const restoreIcloud = async () => {
    haptic.tap();
    if (data.active) return Alert.alert('Finish your workout first', 'A workout is in progress. Finish or cancel it, then restore.');
    if (!icloud.available()) return Alert.alert('iCloud Drive is off', 'Turn on iCloud Drive in Settings › your name › iCloud, then try again.');
    const r = await loadFromIcloud(data);
    if (!r) return Alert.alert('No iCloud backup yet', 'Lift saves one after your next workout.');
    Alert.alert(
      'Replace everything with the iCloud backup?',
      `Saved ${r.savedAt ? dayLabel(r.savedAt) : 'earlier'} · ${r.workouts} workout${r.workouts === 1 ? '' : 's'}.\n\nWhat’s in Lift now will be replaced. Your Google Sheet connection stays as it is.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Replace', style: 'destructive', onPress: () => (haptic.success(), update(() => r.data), nav.home()) },
      ],
    );
  };

  const restoreBackup = async () => {
    haptic.tap();
    try {
      const picked = await File.pickFileAsync({ mimeTypes: ['application/json', 'text/plain'] });
      if (picked.canceled || !picked.result) return;
      const r = readBackup(await picked.result.text(), data);
      if (data.active) return Alert.alert('Finish your workout first', 'A workout is in progress. Finish or cancel it, then restore.');
      Alert.alert(
        'Replace everything with this backup?',
        `Saved ${r.savedAt ? dayLabel(r.savedAt) : 'earlier'} · ${r.workouts} workout${r.workouts === 1 ? '' : 's'}.\n\nWhat’s in Lift now (${data.workouts.length} workout${data.workouts.length === 1 ? '' : 's'}) will be replaced. Your Google Sheet connection stays as it is.`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Replace',
            style: 'destructive',
            onPress: () => {
              haptic.success();
              update(() => r.data);
              nav.home();
            },
          },
        ],
      );
    } catch (e: any) {
      haptic.warn();
      Alert.alert('Couldn’t restore', e?.message ?? 'Try again.');
    }
  };

  const toggleComeback = (on: boolean) => {
    haptic.tap();
    update((d) => ({ ...d, settings: { ...d.settings, comebackSince: on ? Date.now() : null } }));
  };

  const sync = data.sync;
  const waiting = sync.pending.length + sync.removed.length;
  const sheetStatus = !sync.url ? 'Off' : sync.lastError ? 'Needs a look' : waiting ? 'Sending…' : 'Up to date';
  const sheetDot = !sync.url ? null : sync.lastError ? C.orange : waiting ? C.blue : C.green;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <TopBar onBack={() => nav.back()} title="Setup" />
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 4, paddingBottom: 40, gap: 22 }}>
        {notif && notif !== 'on' ? (
          <Pressable onPress={turnOnAlerts} style={{ flexDirection: 'row', gap: 10, padding: 14, borderRadius: 14, backgroundColor: C.orangeDeep, alignItems: 'center' }}>
            <Ionicons name="notifications-off-outline" size={20} color={C.orange} />
            <Text style={{ color: C.text, fontSize: 14, flex: 1 }}>Rest alerts are off, so you won't hear when rest is up with the phone locked.</Text>
            <Text style={{ color: C.blue, fontSize: 14, fontWeight: '700' }}>{notif === 'ask' ? 'Turn on' : 'Settings ›'}</Text>
          </Pressable>
        ) : null}

        <Group label="YOUR WORKOUTS" note="Each exercise can have its own rest; this is for the rest. Past weeks keep the goal they had.">
          <Row
            icon="timer-outline"
            color={C.blue}
            bg={C.blueDeep}
            title="Default rest"
            value={clock(s.restSec)}
            onPress={() =>
              choose('Default rest', 'Starts when you tick a set.', REST_CHOICES.map(clock), (i) => update((d) => ({ ...d, settings: { ...d.settings, restSec: REST_CHOICES[i] } })))
            }
          />
          <Row
            icon="ellipse-outline"
            color={C.blue}
            bg={C.blueDeep}
            title="Weekly goal"
            value={`${s.weeklyGoal} a week`}
            onPress={() =>
              choose('Weekly goal', 'Workouts a week. Meeting it fills the ring and keeps your streak.', GOALS.map((n) => `${n} workout${n === 1 ? '' : 's'}`), (i) =>
                update((d) => ({ ...d, settings: setWeeklyGoal(d.settings, GOALS[i]) })),
              )
            }
          />
        </Group>

        <Group label="PROGRESS" note="Lifts start getting back in by themselves after 3 weeks off. Switch it on to start now: 4 lighter sessions per exercise, then back to normal.">
          <Row
            icon="sunny-outline"
            color="#3FD0C9"
            bg="#10302E"
            title="Getting back in"
            sub={s.comebackSince ? `Since ${dayLabel(s.comebackSince)}` : undefined}
            right={<Switch value={!!s.comebackSince} onValueChange={toggleComeback} trackColor={{ true: '#3FD0C9' }} accessibilityLabel="Getting back in" />}
          />
        </Group>

        <Group label="YOU" note="Your weight is used only to estimate calories for rides, walks and cardio. It stays on your phone.">
          <Row
            icon="scale-outline"
            color={C.blue}
            bg={C.blueDeep}
            title="Your weight"
            sub={s.weightAt ? `Updated ${dayLabel(s.weightAt)}` : undefined}
            value={s.weightLb ? `${s.weightLb} lb` : 'Not set'}
            onPress={() => askWeight(s.weightLb, (lb) => update((d) => ({ ...d, settings: { ...d.settings, weightLb: lb, weightAt: Date.now() } })))}
          />
        </Group>

        <Group label="LIBRARY">
          <Row icon="list" color={C.orange} bg={C.orangeDeep} title="Routines" value={String(data.routines.length)} onPress={() => nav.open({ name: 'routines' })} />
          <Row icon="barbell-outline" color={C.orange} bg={C.orangeDeep} title="Exercises" value={String(data.exercises.length)} onPress={() => nav.open({ name: 'exercises' })} />
        </Group>

        <Group label="CONNECTED">
          <Row icon="musical-notes" color={C.purple} bg={C.purpleDeep} title="Music" value={data.settings.playlistName} onPress={() => nav.open({ name: 'music' })} />
          <Row icon="map-outline" color={C.green} bg={C.greenDeep} title="Rides and walks" sub="Maps and weather" value="Apple Maps & Apple Weather" />
          <Row
            icon="grid-outline"
            color={C.green}
            bg={C.greenDeep}
            title="Google Sheet"
            right={
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                {sheetDot ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: sheetDot }} /> : null}
                <Text style={{ color: C.sub, fontSize: 15 }}>{sheetStatus}</Text>
                <Ionicons name="chevron-forward" size={16} color="#6B7482" />
              </View>
            }
            onPress={() => nav.open({ name: 'sheet' })}
          />
        </Group>

        <Group label="LOCK SCREEN CARD" note="The test starts a 20-second rest card. Lock your phone: at 0:00 it should turn green right away (that's the push server). Then come back here to see what happened.">
          <Row
            icon="paper-plane-outline"
            color={C.blue}
            bg={C.blueDeep}
            title="Push server"
            value={s.pushKey ? 'On' : 'Off'}
            sub={s.pushKey ? pushLine || 'Checking…' : 'Paste Lift’s key to turn the card green on time'}
            onPress={setPushKey}
          />
          <Row
            icon="phone-portrait-outline"
            color={C.blue}
            bg={C.blueDeep}
            title="Last start"
            sub={
              live
                ? `${live.last || 'Not started yet'}${live.at ? ` · ${ago(live.at)}, ${new Date(live.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : ''} · ${live.running} running${live.enabled ? '' : ' · Live Activities off'}`
                : 'Not in this build'
            }
          />
          <Row icon="play-outline" color={C.blue} bg={C.blueDeep} title={testing ? 'Starting…' : 'Test Lock Screen card'} onPress={testing ? undefined : testCard} />
        </Group>

        <Group label="BACKUP" note="With iCloud backup on, Lift saves to iCloud Drive › Lift after each workout, and offers it on a new iPhone. “Save a backup” makes a file you can keep anywhere. Your Google Sheet link and push key are never in a backup.">
          <Row
            icon="cloud-done-outline"
            color={C.blue}
            bg={C.blueDeep}
            title="iCloud backup"
            sub={!s.icloudBackup ? 'Off' : !icloud.available() ? 'iCloud Drive is off on this iPhone' : s.lastIcloudAt ? `Saved ${ago(s.lastIcloudAt).toLowerCase()}, ${new Date(s.lastIcloudAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : 'Saves after your next workout'}
            right={<Switch value={s.icloudBackup} onValueChange={(on) => update((d) => ({ ...d, settings: { ...d.settings, icloudBackup: on } }))} accessibilityLabel="iCloud backup" />}
          />
          <Row icon="refresh-outline" color={C.blue} bg={C.blueDeep} title="Restore from iCloud" onPress={restoreIcloud} />
          <Row icon="cloud-upload-outline" color={C.blue} bg={C.blueDeep} title="Save a backup file" value={s.lastBackupAt ? ago(s.lastBackupAt) : 'Never'} onPress={saveBackup} />
          <Row icon="cloud-download-outline" color={C.blue} bg={C.blueDeep} title="Restore from a file" onPress={restoreBackup} />
        </Group>

        <Text style={{ color: '#6B7482', fontSize: 12, textAlign: 'center', lineHeight: 18 }}>
          The rest timer is the only alert Lift sends.{'\n'}
          Lift {Constants.expoConfig?.version ?? '1.0.0'}
          {Constants.platform?.ios?.buildNumber ? ` (${Constants.platform.ios.buildNumber})` : ''}
          {Updates.updateId ? ` · update ${Updates.updateId.slice(0, 8)}` : ''}
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}
