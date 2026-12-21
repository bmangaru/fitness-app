import { requireOptionalNativeModule } from 'expo';

/** The rest countdown on the Lock Screen. Missing in Expo Go, so every call is optional. */
type NativeModule = {
  start(title: string, subtitle: string, body: string, endsAtMs: number, totalSec: number): Promise<void>;
  update(endsAtMs: number, totalSec: number): Promise<void>;
  end(): Promise<void>;
  read(): { endsAt: number; totalSec: number };
  isEnabled(): boolean;
};

const Native = requireOptionalNativeModule<NativeModule>('LiftRest');

export const isLiveRestAvailable = !!Native;

export function startLiveRest(title: string, subtitle: string, body: string, endsAtMs: number, totalSec: number) {
  Native?.start(title, subtitle, body, endsAtMs, totalSec).catch(() => {});
}

export function updateLiveRest(endsAtMs: number, totalSec: number) {
  Native?.update(endsAtMs, totalSec).catch(() => {});
}

export function endLiveRest() {
  Native?.end().catch(() => {});
}

/** The rest as the Lock Screen buttons left it. null when not available. */
export function readLiveRest(): { endsAt: number; totalSec: number } | null {
  try {
    return Native?.read() ?? null;
  } catch {
    return null;
  }
}
