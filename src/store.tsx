import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { Data, Exercise, Routine } from './types';

const KEY = 'lift.data.v1';

// Starting list, copied from your Shortcut's Push / Pull / Legs menu. All editable in Setup.
const ex = (id: string, name: string, group: Exercise['group'], cue = ''): Exercise => ({ id, name, group, cue, restSec: null });

const EXERCISES: Exercise[] = [
  ex('bench', 'Bench Press', 'push'),
  ex('lateral', 'Lateral Raises', 'push'),
  ex('tricep', 'Tricep Extension', 'push'),
  ex('pulldown', 'Lat Pulldown', 'pull'),
  ex('rows', 'Rows', 'pull', 'Push hips back · Seat one down from top'),
  ex('bicep', 'Bicep Curls', 'pull'),
  ex('hammer', 'Hammer Curls', 'pull'),
  ex('legpress', 'Leg Press', 'legs'),
  ex('rdl', 'RDL', 'legs'),
  ex('quad', 'Quad Extensions', 'legs', 'Back support: 6'),
  ex('hamstring', 'Hamstring Curl', 'legs'),
];

const ROUTINES: Routine[] = [
  { id: 'push', name: 'Push', exerciseIds: ['bench', 'lateral', 'tricep'] },
  { id: 'pull', name: 'Pull', exerciseIds: ['pulldown', 'rows', 'bicep', 'hammer'] },
  { id: 'legs', name: 'Legs', exerciseIds: ['legpress', 'rdl', 'quad', 'hamstring'] },
];

export const DEFAULTS: Data = {
  version: 1,
  exercises: EXERCISES,
  routines: ROUTINES,
  workouts: [],
  active: null,
  rest: null,
  settings: { restSec: 120, playlistName: 'Lofi' },
};

type Ctx = {
  data: Data;
  ready: boolean;
  update: (fn: (d: Data) => Data) => void;
};

const DataContext = createContext<Ctx | null>(null);

export function DataProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<Data>(DEFAULTS);
  const [ready, setReady] = useState(false);
  const saving = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef<Data | null>(null);

  // Save right away when the app goes to the background, so nothing typed is lost.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st !== 'active' && latest.current) {
        if (saving.current) clearTimeout(saving.current);
        AsyncStorage.setItem(KEY, JSON.stringify(latest.current)).catch(() => {});
      }
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => {
        if (!raw) return;
        try {
          const saved = JSON.parse(raw);
          setData({ ...DEFAULTS, ...saved, settings: { ...DEFAULTS.settings, ...saved.settings } });
        } catch {
          // Corrupt data: keep the defaults.
        }
      })
      .finally(() => setReady(true));
  }, []);

  // Typing in a set changes data on every key, so saves are bunched up (0.4 s).
  const update = useCallback((fn: (d: Data) => Data) => {
    setData((prev) => {
      const next = fn(prev);
      latest.current = next;
      if (saving.current) clearTimeout(saving.current);
      saving.current = setTimeout(() => {
        AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
      }, 400);
      return next;
    });
  }, []);

  return <DataContext.Provider value={{ data, ready, update }}>{children}</DataContext.Provider>;
}

export function useData(): Ctx {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData must be used inside DataProvider');
  return ctx;
}

export function useExercise(id: string) {
  const { data } = useData();
  return data.exercises.find((e) => e.id === id);
}
