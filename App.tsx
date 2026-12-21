import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import TabBar, { Tab, useTabBarHeight } from './src/components/TabBar';
import ActiveWorkoutScreen from './src/screens/ActiveWorkoutScreen';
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
import * as haptic from './src/haptics';
import { allMedalProgress, diffMedals } from './src/progress';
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
  | { name: 'routine'; id: string | null }
  | { name: 'music' }
  | { name: 'medals' }
  | { name: 'addPast' }
  | { name: 'exercises' }
  | { name: 'routines' }
  | { name: 'sheet' };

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
  const [pages, setPages] = useState<Page[]>([]);
  const tabBarHeight = useTabBarHeight();
  useSheetSync();

  const nav: Nav = {
    open: useCallback((p: Page) => setPages((s) => [...s, p]), []),
    back: useCallback(() => setPages((s) => s.slice(0, -1)), []),
    home: useCallback((t?: Tab) => {
      setPages([]);
      if (t) setTab(t);
    }, []),
    replace: useCallback((p: Page) => setPages((s) => [...s.slice(0, -1), p]), []),
  };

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

  if (!ready) return <View style={{ flex: 1, backgroundColor: C.bg }} />;

  const page = pages[pages.length - 1];
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <TabPager tab={tab} onTab={setTab} nav={nav} bottomInset={tabBarHeight} />
      {page ? <View style={[StyleSheet.absoluteFill, { backgroundColor: C.bg }]}>{renderPage(page, nav)}</View> : null}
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
      return <WorkoutDetailScreen key={page.id} id={page.id} nav={nav} />;
    case 'setup':
      return <SetupScreen nav={nav} />;
    case 'exercise':
      return <ExerciseEditor key={page.id ?? 'new'} id={page.id} nav={nav} />;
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
  }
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

  // A tab tap (or nav.home) slides to that page.
  useEffect(() => {
    if (shown.current !== index) {
      shown.current = index;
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
      haptic.tick();
      onTab(ORDER[i]);
    }
    return i;
  };

  /** Safety net: if a swipe ever stops between pages, slide to the nearest one. */
  const snapTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const snap = (x: number) => {
    clearTimeout(snapTimer.current);
    snapTimer.current = setTimeout(() => {
      const i = light(x);
      if (Math.abs(x - i * width) > 1) ref.current?.scrollTo({ x: i * width, animated: true });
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
        onScrollBeginDrag={() => clearTimeout(snapTimer.current)}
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
    <SafeAreaProvider>
      <UpdateGate>
        <DataProvider>
          <Router />
        </DataProvider>
      </UpdateGate>
      <StatusBar style="light" />
    </SafeAreaProvider>
  );
}
