import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import OverlayFrame from './src/components/Overlay';
import TabBar, { Tab, useTabBarHeight } from './src/components/TabBar';
import ActiveWorkoutScreen from './src/screens/ActiveWorkoutScreen';
import ExerciseHistoryScreen from './src/screens/ExerciseHistoryScreen';
import SetupNotesScreen from './src/screens/SetupNotesScreen';
import ExerciseEditor from './src/screens/ExerciseEditor';
import ExercisesScreen from './src/screens/ExercisesScreen';
import RoutinesScreen from './src/screens/RoutinesScreen';
import SheetScreen from './src/screens/SheetScreen';
import FinishScreen from './src/screens/FinishScreen';
import HistoryScreen from './src/screens/HistoryScreen';
import MedalsScreen from './src/screens/MedalsScreen';
import PastWorkoutScreen from './src/screens/PastWorkoutScreen';
import MusicScreen from './src/screens/MusicScreen';
import ProgressScreen from './src/screens/ProgressScreen';
import RoutineEditor from './src/screens/RoutineEditor';
import SetupScreen from './src/screens/SetupScreen';
import WorkoutDetailScreen from './src/screens/WorkoutDetailScreen';
import WorkoutScreen from './src/screens/WorkoutScreen';
import CardioScreen from './src/screens/CardioScreen';
import RideScreen, { OutdoorDetailScreen } from './src/screens/RideScreen';
import * as haptic from './src/haptics';
import { allMedalProgress, diffMedals } from './src/progress';
import { configurePush } from './modules/lift-rest';
import { loadFromIcloud, saveToIcloud } from './src/icloudBackup';
import { newDeviceId, PUSH_URL } from './src/push';
import { scheduleAlerts } from './src/reminders';
import { DataProvider, useData } from './src/store';
import { C } from './src/theme';
import UpdateGate from './src/UpdateGate';
import { useSheetSync } from './src/useSheetSync';

/** Full-screen pages that open on top of the tabs. They stack, so Back returns to the one before. */
export type Page =
  | { name: 'active' }
  | { name: 'finish'; unfinished: 'complete' | 'discard' }
  | { name: 'workout'; id: string }
  | { name: 'setup' }
  | { name: 'exercise'; id: string | null }
  | { name: 'exerciseHistory'; id: string }
  | { name: 'setupNotes'; id: string }
  | { name: 'routine'; id: string | null }
  | { name: 'music' }
  | { name: 'medals' }
  | { name: 'addPast' }
  | { name: 'exercises' }
  | { name: 'routines' }
  | { name: 'sheet' }
  | { name: 'cardio' }
  | { name: 'ride'; kind: 'ride' | 'walk' };

type Entry = { key: number; page: Page; instant: boolean };

/** These rise from the bottom (and close with ⌄); the rest slide in from the right. */
const SHEETS = new Set<Page['name']>(['active', 'finish', 'music', 'addPast', 'ride']);

export type Nav = {
  open: (p: Page) => void;
  back: () => void;
  /** Close every page and show a tab. */
  home: (tab?: Tab) => void;
  /** Swap the current page for another. */
  replace: (p: Page) => void;
};

function Router() {
  const { ready, data, update } = useData();
  const [tab, setTab] = useState<Tab>('workout');
  // Each open page has a key (so it keeps its state) and can be sliding out.
  const [pages, setPages] = useState<Entry[]>([]);
  const [closing, setClosing] = useState<{ key: number; then: 'pop' | 'clear'; tab?: Tab } | null>(null);
  const nextKey = useRef(1);
  const entry = (p: Page, instant = false): Entry => ({ key: nextKey.current++, page: p, instant });
  const tabBarHeight = useTabBarHeight();
  useSheetSync();

  // Opening slides the page in; Back and Home slide the top page out first.
  const pagesRef = useRef(pages);
  pagesRef.current = pages;
  const nav: Nav = {
    open: useCallback((p: Page) => setPages((s) => [...s, entry(p)]), []),
    back: useCallback(() => {
      const top = pagesRef.current[pagesRef.current.length - 1];
      if (top) setClosing((c) => c ?? { key: top.key, then: 'pop' });
    }, []),
    home: useCallback((t?: Tab) => {
      const top = pagesRef.current[pagesRef.current.length - 1];
      if (t) setTab(t);
      if (top) setClosing({ key: top.key, then: 'clear' });
    }, []),
    replace: useCallback((p: Page) => setPages((s) => [...s.slice(0, -1), entry(p, true)]), []),
  };
  const finishClosing = useCallback(() => {
    setClosing((c) => {
      if (c) setPages((s) => (c.then === 'clear' ? s.filter((e) => e.key > c.key) : s.filter((e) => e.key !== c.key)));
      return null;
    });
  }, []);
  // Swiped away: it's already off screen, so just drop it.
  const dismissed = useCallback((key: number) => setPages((s) => s.filter((e) => e.key !== key)), []);

  // The push server: give this phone an id once, and keep the native side up to date.
  useEffect(() => {
    if (!ready) return;
    const { pushKey, pushDevice } = data.settings;
    if (!pushDevice) {
      update((d) => ({ ...d, settings: { ...d.settings, pushDevice: newDeviceId() } }));
      return;
    }
    configurePush(PUSH_URL, pushKey, pushDevice);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, data.settings.pushKey, data.settings.pushDevice]);

  // Old streak / monthly / reminder alerts from earlier versions get cleared once.
  useEffect(() => {
    if (ready) scheduleAlerts();
  }, [ready]);

  // A deleted workout can take a medal tier away: the record steps back quietly, so earning it
  // again celebrates again. New tiers are only celebrated where a workout is saved.
  useEffect(() => {
    if (!ready) return;
    const { record, changed, newlyEarned } = diffMedals(allMedalProgress(data.workouts, data.settings), data.medalRecord);
    if (changed && !newlyEarned.length) update((d) => ({ ...d, medalRecord: record }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, data.workouts]);

  // iCloud backup: a few seconds after your workouts change (a workout saved, edited or deleted),
  // and when Lift goes to the background with unsaved changes. Never during a workout.
  const latest = useRef(data);
  latest.current = data;
  const dirty = useRef(false);
  const firstWorkouts = useRef(true);
  const backupNow = useCallback(async () => {
    const d = latest.current;
    if (!d.settings.icloudBackup || d.active) return;
    dirty.current = false;
    const r = await saveToIcloud(d);
    if (r === 'Saved') update((x) => ({ ...x, settings: { ...x.settings, lastIcloudAt: Date.now() } }));
  }, [update]);
  useEffect(() => {
    if (!ready) return;
    if (firstWorkouts.current) {
      firstWorkouts.current = false;
      return;
    }
    dirty.current = true;
    const t = setTimeout(backupNow, 4000);
    return () => clearTimeout(t);
  }, [ready, data.workouts, data.exercises, data.routines, backupNow]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'background' && dirty.current) backupNow();
    });
    return () => sub.remove();
  }, [backupNow]);

  // A new (empty) iPhone with a backup in iCloud: offer it once.
  useEffect(() => {
    if (!ready || data.settings.icloudOffered || data.workouts.length || !data.settings.icloudBackup) return;
    let gone = false;
    (async () => {
      const r = await loadFromIcloud(latest.current);
      if (gone) return;
      update((d) => ({ ...d, settings: { ...d.settings, icloudOffered: true } }));
      if (!r || !r.workouts) return;
      Alert.alert('Restore from iCloud?', `Lift found a backup in your iCloud Drive with ${r.workouts} workout${r.workouts === 1 ? '' : 's'}.`, [
        { text: 'Not now', style: 'cancel' },
        { text: 'Restore', onPress: () => update(() => ({ ...r.data, settings: { ...r.data.settings, icloudOffered: true } })) },
      ]);
    })();
    return () => {
      gone = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  if (!ready) return <View style={{ flex: 1, backgroundColor: C.bg }} />;

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <TabPager tab={tab} onTab={setTab} nav={nav} bottomInset={tabBarHeight} />
      {pages.map((e) =>
        // Going home: only the top page slides away. The ones under it are already done
        // (an ended workout under Finish would flash "no workout" otherwise).
        closing?.then === 'clear' && e.key < closing.key ? null : (
        <OverlayFrame
          key={e.key}
          kind={SHEETS.has(e.page.name) ? 'sheet' : 'push'}
          instant={e.instant}
          closing={closing?.key === e.key}
          onClosed={finishClosing}
          onDismiss={() => dismissed(e.key)}
        >
          {renderPage(e.page, nav)}
        </OverlayFrame>
        ),
      )}
    </View>
  );
}

function renderPage(page: Page, nav: Nav) {
  switch (page.name) {
    case 'active':
      return <ActiveWorkoutScreen nav={nav} />;
    case 'finish':
      return <FinishScreen nav={nav} unfinished={page.unfinished} />;
    case 'workout':
      return <WorkoutPage key={page.id} id={page.id} nav={nav} />;
    case 'setup':
      return <SetupScreen nav={nav} />;
    case 'exercise':
      return <ExerciseEditor key={page.id ?? 'new'} id={page.id} nav={nav} />;
    case 'exerciseHistory':
      return <ExerciseHistoryScreen key={page.id} id={page.id} nav={nav} />;
    case 'setupNotes':
      return <SetupNotesScreen key={page.id} id={page.id} nav={nav} />;
    case 'routine':
      return <RoutineEditor key={page.id ?? 'new'} id={page.id} nav={nav} />;
    case 'music':
      return <MusicScreen nav={nav} />;
    case 'medals':
      return <MedalsScreen nav={nav} />;
    case 'addPast':
      return <PastWorkoutScreen nav={nav} />;
    case 'exercises':
      return <ExercisesScreen nav={nav} />;
    case 'routines':
      return <RoutinesScreen nav={nav} />;
    case 'sheet':
      return <SheetScreen nav={nav} />;
    case 'cardio':
      return <CardioScreen nav={nav} />;
    case 'ride':
      return <RideScreen kind={page.kind} nav={nav} />;
  }
}

/** A saved workout: rides and walks get their own summary. */
function WorkoutPage({ id, nav }: { id: string; nav: Nav }) {
  const { data } = useData();
  return data.workouts.find((w) => w.id === id)?.outdoor ? <OutdoorDetailScreen id={id} nav={nav} /> : <WorkoutDetailScreen id={id} nav={nav} />;
}

const ORDER: Tab[] = ['history', 'workout', 'progress'];

/**
 * History · Workout · Progress side by side: swipe between them, or tap the tab bar.
 * The tab bar follows the swipe. All three stay loaded, so each keeps its place.
 */
function TabPager({ tab, onTab, nav, bottomInset }: { tab: Tab; onTab: (t: Tab) => void; nav: Nav; bottomInset: number }) {
  const { width } = useWindowDimensions();
  const ref = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const index = ORDER.indexOf(tab);
  const shown = useRef(index);
  const dragFrom = useRef(index);

  // A tab tap (or nav.home) slides to that page.
  useEffect(() => {
    if (shown.current !== index) {
      shown.current = index;
      dragFrom.current = index; // a tap isn't a swipe: no settle tick
      ref.current?.scrollTo({ x: index * width, animated: true });
    }
  }, [index, width]);
  // Keep the page lined up if the screen width changes.
  useEffect(() => {
    ref.current?.scrollTo({ x: shown.current * width, animated: false });
  }, [width]);

  // The page you start on is set once. Passing it again on every redraw fought the swipe
  // and could leave it stuck halfway between two pages.
  const startOffset = useRef({ x: index * width, y: 0 }).current;

  /** Which page a scroll position is on, and light that tab. */
  const light = (x: number) => {
    const i = Math.max(0, Math.min(ORDER.length - 1, Math.round(x / width)));
    if (i !== shown.current) {
      shown.current = i;
      onTab(ORDER[i]);
    }
    return i;
  };

  // The tick plays once the page has settled, not when the tab bar switches mid-swipe.
  const settled = (x: number) => {
    const i = light(x);
    if (i !== dragFrom.current) haptic.tick();
    dragFrom.current = i;
  };

  /** Safety net: if a swipe ever stops between pages, slide to the nearest one. */
  const snapTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const snap = (x: number) => {
    clearTimeout(snapTimer.current);
    snapTimer.current = setTimeout(() => {
      const i = light(x);
      if (Math.abs(x - i * width) > 1) ref.current?.scrollTo({ x: i * width, animated: true });
      settled(i * width);
    }, 120);
  };
  useEffect(() => () => clearTimeout(snapTimer.current), []);

  return (
    <>
      <ScrollView
        ref={ref}
        horizontal
        pagingEnabled
        bounces={false}
        showsHorizontalScrollIndicator={false}
        directionalLockEnabled
        keyboardShouldPersistTaps="handled"
        contentOffset={startOffset}
        scrollEventThrottle={32}
        onScroll={(e) => light(e.nativeEvent.contentOffset.x)}
        onScrollBeginDrag={() => {
          clearTimeout(snapTimer.current);
          dragFrom.current = shown.current;
        }}
        onScrollEndDrag={(e) => snap(e.nativeEvent.contentOffset.x)}
        onMomentumScrollBegin={() => clearTimeout(snapTimer.current)}
        onMomentumScrollEnd={(e) => snap(e.nativeEvent.contentOffset.x)}
      >
        <View style={{ width }}>
          <HistoryScreen bottomInset={bottomInset} nav={nav} />
        </View>
        <View style={{ width }}>
          <WorkoutScreen bottomInset={bottomInset} nav={nav} />
        </View>
        <View style={{ width }}>
          <ProgressScreen bottomInset={bottomInset} nav={nav} />
        </View>
      </ScrollView>
      <TabBar tab={tab} onChange={onTab} />
    </>
  );
}

export default function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: C.bg }}>
      <SafeAreaProvider>
        <UpdateGate>
          <DataProvider>
            <Router />
          </DataProvider>
        </UpdateGate>
        <StatusBar style="light" />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
