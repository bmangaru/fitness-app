import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { freshData, migrate } from './migrate';
import type { Data } from './types';

const KEY = 'lift.data.v1';

export const DEFAULTS: Data = freshData();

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
          setData(migrate(JSON.parse(raw)));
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
