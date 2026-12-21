import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useState } from 'react';
import { AppState, View } from 'react-native';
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
import { allMedalProgress, diffMedals } from './src/progress';
import { scheduleAlerts } from './src/reminders';
import { DataProvider, useData } from './src/store';
import { C } from './src/theme';
import UpdateGate from './src/UpdateGate';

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
  if (page) {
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

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      {tab === 'workout' ? (
        <WorkoutScreen bottomInset={tabBarHeight} nav={nav} />
      ) : tab === 'history' ? (
        <HistoryScreen bottomInset={tabBarHeight} nav={nav} />
      ) : (
        <ProgressScreen bottomInset={tabBarHeight} nav={nav} />
      )}
      <TabBar tab={tab} onChange={setTab} />
    </View>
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
