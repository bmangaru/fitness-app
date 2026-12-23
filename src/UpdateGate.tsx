import * as Updates from 'expo-updates';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Image, Text, View } from 'react-native';
import { C } from './theme';

const CHECK_TIMEOUT_MS = 8000; // don't hold up the app forever on slow or no internet
const DOWNLOAD_TIMEOUT_MS = 90000; // once an update is found, wait for it: no second open needed
const RECHECK_AFTER_MS = 30 * 60 * 1000; // re-check when you come back after 30+ min

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T | null> {
  return Promise.race([p, new Promise<null>((r) => setTimeout(() => r(null), ms))]);
}

/**
 * Checks for an `eas update` every time the app opens. If there is one, it shows
 * "Updating Lift…", downloads it and restarts into it, so you never need to
 * open the app twice. Off in Expo Go / development.
 */
export default function UpdateGate({ children }: { children: React.ReactNode }) {
  const enabled = Updates.isEnabled && !__DEV__;
  const [phase, setPhase] = useState<'checking' | 'updating' | 'ready'>(enabled ? 'checking' : 'ready');
  const lastCheck = useRef(0);

  const check = useCallback(
    async (showChecking: boolean) => {
      if (!enabled) return;
      lastCheck.current = Date.now();
      if (showChecking) setPhase('checking');
      try {
        const result = await withTimeout(Updates.checkForUpdateAsync(), CHECK_TIMEOUT_MS);
        if (result?.isAvailable) {
          setPhase('updating');
          // Stay on "Updating Lift…" until the download is done, so the new version opens straight away.
          let fetched = await withTimeout(Updates.fetchUpdateAsync(), DOWNLOAD_TIMEOUT_MS);
          if (!fetched) fetched = await withTimeout(Updates.fetchUpdateAsync(), 30000); // one retry on a slow line
          if (fetched?.isNew) {
            await Updates.reloadAsync(); // restarts into the new version
            return;
          }
        }
      } catch {
        // Offline or the update server is down: just open the current version.
      }
      setPhase('ready');
    },
    [enabled],
  );

  useEffect(() => {
    check(true);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && Date.now() - lastCheck.current > RECHECK_AFTER_MS) check(false);
      // An update that finished downloading in the background: use it next time the app opens fresh.
    });
    return () => sub.remove();
  }, [check]);

  if (phase === 'ready') return <>{children}</>;

  return (
    <View style={{ flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', gap: 20 }}>
      <Image source={require('../assets/icon-dark.png')} style={{ width: 96, height: 96, borderRadius: 22 }} />
      {phase === 'updating' ? (
        <>
          <ActivityIndicator color={C.blue} />
          <Text style={{ color: C.text, fontSize: 17, fontWeight: '600' }}>Updating Lift…</Text>
          <Text style={{ color: C.sub, fontSize: 14 }}>Getting the latest version</Text>
        </>
      ) : (
        <ActivityIndicator color={C.sub} />
      )}
    </View>
  );
}
