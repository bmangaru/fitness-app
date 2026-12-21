import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Nav } from '../../App';
import { Group, Row } from '../components/SettingsList';
import { Button, TopBar } from '../components/ui';
import * as haptic from '../haptics';
import { ago } from '../logic';
import { useData } from '../store';
import { looksLikeScriptUrl, makeKey, queueAll } from '../sync';
import { C } from '../theme';
import { syncNow } from '../useSheetSync';

const STEPS = [
  'On a computer, make a new Google Sheet.',
  'Extensions → Apps Script. Delete what’s there and paste in LiftSheetSync.gs from the google-sheet folder of the Lift code. Save.',
  'Deploy → New deployment → type Web app. Execute as: Me. Who has access: Anyone. Deploy, and allow access when Google asks.',
  'Copy the Web app URL (ends in /exec), get it to your phone, paste it here and tap Connect.',
];

/** Google Sheet: how it's doing, and the few things you can do about it. */
export default function SheetScreen({ nav }: { nav: Nav }) {
  const { data, update } = useData();
  const sync = data.sync;
  const [draft, setDraft] = useState('');
  const [help, setHelp] = useState(!sync.url);

  const saved = data.workouts.filter((w) => w.finishedAt != null).length;
  const waiting = sync.pending.length + sync.removed.length;
  const copied = Math.max(0, saved - sync.pending.length);

  const connect = (raw: string) => {
    const url = raw.trim();
    if (!looksLikeScriptUrl(url)) {
      haptic.warn();
      Alert.alert('That link doesn’t look right', 'Use the Web app URL from Deploy in your sheet’s script. It starts with https://script.google.com/macros/s/ and ends in /exec.');
      return false;
    }
    haptic.success();
    // A new sheet gets everything; the same sheet just keeps going.
    update((d) => ({ ...d, sync: url === d.sync.url ? d.sync : { ...queueAll(d), url, key: d.sync.key ?? makeKey() } }));
    setDraft('');
    setHelp(false);
    setTimeout(syncNow, 400);
    return true;
  };

  const changeLink = () =>
    Alert.prompt('Sheet link', 'Paste the Web app URL that ends in /exec.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Save', onPress: (t?: string) => t && connect(t) }], 'plain-text', sync.url);

  const sendAll = () =>
    Alert.alert('Send everything again?', `All ${saved} workouts go to the sheet again. Rows already there are replaced, not doubled.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Send',
        onPress: () => {
          haptic.tap();
          update((d) => ({ ...d, sync: queueAll(d) }));
          setTimeout(syncNow, 300);
        },
      },
    ]);

  const stop = () =>
    Alert.alert('Stop copying to the sheet?', 'Your sheet keeps what’s already there. You can connect again any time.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Stop',
        style: 'destructive',
        onPress: () => {
          haptic.thud();
          update((d) => ({ ...d, sync: { ...d.sync, url: '', pending: [], removed: [], lastError: null } }));
          setHelp(true);
        },
      },
    ]);

  const state = !sync.url ? 'off' : sync.lastError ? 'error' : waiting ? 'sending' : 'ok';
  const look = {
    off: { icon: 'grid-outline' as const, color: C.sub, bg: C.line, title: 'Not connected', line: 'Copy your workouts to your own Google Sheet, for looking at on a computer.' },
    error: { icon: 'alert' as const, color: C.orange, bg: C.orangeDeep, title: 'Needs a look', line: sync.lastError ?? '' },
    sending: { icon: 'arrow-up' as const, color: C.blue, bg: C.blueDeep, title: 'Sending…', line: `${waiting} change${waiting === 1 ? '' : 's'} on the way` },
    ok: { icon: 'checkmark' as const, color: C.green, bg: C.greenDeep, title: 'Up to date', line: sync.lastSentAt ? `Last sent ${ago(sync.lastSentAt).toLowerCase()}` : 'Connected' },
  }[state];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <TopBar onBack={() => nav.back()} title="Google Sheet" />
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 4, paddingBottom: 40, gap: 22 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
        <View style={st.status}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={[st.badge, { backgroundColor: look.bg }]}>
              <Ionicons name={look.icon} size={22} color={look.color} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ color: C.text, fontSize: 20, fontWeight: '700' }}>{look.title}</Text>
              <Text style={{ color: state === 'error' ? C.orange : C.sub, fontSize: 14 }}>{look.line}</Text>
            </View>
          </View>
          {sync.url ? (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={st.stat}>
                <Text style={st.statNum}>{copied}</Text>
                <Text style={st.statLabel}>workouts copied</Text>
              </View>
              <View style={st.stat}>
                <Text style={st.statNum}>{waiting}</Text>
                <Text style={st.statLabel}>waiting to send</Text>
              </View>
            </View>
          ) : null}
          {state === 'error' ? <Button label="Try again" kind="secondary" onPress={syncNow} /> : null}
          <Text style={{ color: C.sub, fontSize: 13, lineHeight: 18 }}>
            New, edited and deleted workouts copy over by themselves when the app is open. Your sheet never changes the app.
          </Text>
        </View>

        {!sync.url ? (
          <Group label="CONNECT">
            <View style={{ padding: 14, gap: 10 }}>
              <TextInput
                value={draft}
                onChangeText={setDraft}
                placeholder="https://script.google.com/macros/s/…/exec"
                placeholderTextColor="#4A5260"
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                accessibilityLabel="Sheet link"
                style={{ color: C.text, backgroundColor: C.line, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 11, fontSize: 14 }}
              />
              <Button label="Connect" onPress={() => connect(draft)} />
            </View>
          </Group>
        ) : (
          <Group label="SHEET">
            <Row icon="paper-plane-outline" color={C.blue} bg={C.blueDeep} title="Send everything again" sub={`Rebuilds every tab from your ${saved} workouts`} onPress={sendAll} />
            <Row icon="link" color={C.blue} bg={C.blueDeep} title="Sheet link" value={`…${sync.url.replace(/\/exec$/, '').slice(-6)}/exec`} onPress={changeLink} />
            <Row icon="help-circle-outline" color={C.blue} bg={C.blueDeep} title="How to set it up" sub="4 steps, on a computer" onPress={() => setHelp(!help)} />
          </Group>
        )}

        {help ? (
          <Group label="SETTING IT UP">
            <View style={{ padding: 14, gap: 12 }}>
              {STEPS.map((t, i) => (
                <View key={i} style={{ flexDirection: 'row', gap: 10 }}>
                  <View style={st.stepNum}>
                    <Text style={{ color: C.blue, fontSize: 13, fontWeight: '800' }}>{i + 1}</Text>
                  </View>
                  <Text style={{ flex: 1, color: C.text, fontSize: 14, lineHeight: 20 }}>{t}</Text>
                </View>
              ))}
            </View>
          </Group>
        ) : null}

        {sync.url ? (
          <>
            <Group label="PRIVACY">
              <Row icon="lock-closed" color={C.green} bg={C.greenDeep} title="Locked to this phone" sub="Your sheet only takes updates that carry this phone’s secret key." />
            </Group>
            <Pressable onPress={stop} style={({ pressed }) => [st.stop, pressed && { opacity: 0.7 }]} accessibilityRole="button">
              <Text style={{ color: C.red, fontSize: 16, fontWeight: '600' }}>Stop copying to the sheet</Text>
            </Pressable>
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  status: { backgroundColor: C.card, borderRadius: 16, padding: 18, gap: 14 },
  badge: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  stat: { flex: 1, gap: 2, padding: 12, borderRadius: 12, backgroundColor: '#13171D' },
  statNum: { color: C.text, fontSize: 22, fontWeight: '700' },
  statLabel: { color: C.sub, fontSize: 12 },
  stepNum: { width: 24, height: 24, borderRadius: 12, backgroundColor: C.blueDeep, alignItems: 'center', justifyContent: 'center' },
  stop: { height: 48, borderRadius: 14, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' },
});
