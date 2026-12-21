import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import TabBar, { Tab, useTabBarHeight } from './src/components/TabBar';
import ActiveWorkoutScreen from './src/screens/ActiveWorkoutScreen';
import ExerciseEditor from './src/screens/ExerciseEditor';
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
  | { name: 'addPast' };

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

  // Alerts are planned again whenever workouts or settings change, and when the app opens.
  useEffect(() => {
    if (!ready) return;
    const id = setTimeout(() => scheduleAlerts(data), 1500);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, data.workouts, data.settings]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => st === 'active' && ready && scheduleAlerts(data));
    return () => sub.remove();
  }, [ready, data]);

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

  const settle = (x: number) => {
    const i = Math.max(0, Math.min(ORDER.length - 1, Math.round(x / width)));
    if (i !== shown.current) {
      shown.current = i;
      haptic.tick();
      onTab(ORDER[i]);
    }
  };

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
        contentOffset={{ x: index * width, y: 0 }}
        onMomentumScrollEnd={(e) => settle(e.nativeEvent.contentOffset.x)}
        scrollEventThrottle={16}
        onScroll={(e) => {
          // The tab bar switches as soon as you're past halfway.
          const i = Math.round(e.nativeEvent.contentOffset.x / width);
          if (i !== shown.current && i >= 0 && i < ORDER.length) settle(e.nativeEvent.contentOffset.x);
        }}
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
