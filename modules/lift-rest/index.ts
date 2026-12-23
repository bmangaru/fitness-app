import { requireOptionalNativeModule } from 'expo';
import type { Feel } from '../../src/types';

/** What the Lock Screen card shows while resting, when rest is over, and the "How was it?" faces. */
export type LiveInfo = {
  /** "Chest Press" or "Next: Lateral Raises" */
  title: string;
  /** "Set 3 next · try 110 × 10" */
  subtitle: string;
  /** When rest is over: "Time for set 3" */
  overTitle: string;
  /** "Chest Press · rested 1:30" */
  overSub: string;
  /** "110 × 10", or "" */
  target: string;
  /** "last time 110 × 9", or "" */
  last: string;
  /** Exercise to ask "How was it?" about, or "" */
  ask: string;
  /** Which exercise of which workout the answer belongs to. */
  askId: string;
  /** Answer already given, or "" */
  answer: Feel | '';
  /** The line shown after each answer: "next time Chest Press 110 × 11". `suggest` is the face
   *  Lift suggests ("right"), ringed on the Lock Screen; it rides in lines so the card's shape stays the same. */
  lines: Record<Feel, string> & { suggest?: Feel | '' };
};

/** The rest countdown on the Lock Screen. Missing in Expo Go, so every call is optional. */
type NativeModule = {
  start(info: LiveInfo, body: string, endsAtMs: number, totalSec: number): Promise<string>;
  update(endsAtMs: number, totalSec: number): Promise<void>;
  answer(feel: string): Promise<void>;
  end(): Promise<void>;
  read(): { endsAt: number; totalSec: number; feel?: string; feelFor?: string };
  isEnabled(): boolean;
  headphones(): boolean;
  icloudAvailable(): boolean;
  icloudWrite(name: string, text: string): Promise<string>;
  icloudRead(name: string): Promise<string | null>;
  configurePush(url: string, key: string, device: string): void;
  pushStatus(): { sent: string; at: number; hasToken: boolean };
  ding(): Promise<void>;
  status(): { last: string; at: number; running: number; enabled: boolean };
};

const Native = requireOptionalNativeModule<NativeModule>('LiftRest');

export const isLiveRestAvailable = !!Native;

/** Starts the card. Resolves with what happened ("Started", or why not). */
export function startLiveRest(info: LiveInfo, body: string, endsAtMs: number, totalSec: number): Promise<string> {
  if (!Native) return Promise.resolve('Not in this build');
  return Native.start(info, body, Math.round(endsAtMs), Math.round(totalSec)).catch((e: any) => `Lift couldn’t start it: ${e?.message ?? e}`);
}

export type LiveStatus = { last: string; at: number; running: number; enabled: boolean };

/** For Setup: the last start's result and how many cards are running. null when not in this build. */
export function liveRestStatus(): LiveStatus | null {
  try {
    return Native?.status?.() ?? null;
  } catch {
    return null;
  }
}

export function updateLiveRest(endsAtMs: number, totalSec: number) {
  Native?.update(endsAtMs, totalSec).catch(() => {});
}

/** Answered in the app: the Lock Screen swaps its faces for the answer. */
export function answerLiveRest(feel: Feel) {
  Native?.answer(feel).catch(() => {});
}

export function endLiveRest() {
  Native?.end().catch(() => {});
}

/** The rest as the Lock Screen buttons left it, and any face tapped there. null when not available. */
export function readLiveRest(): { endsAt: number; totalSec: number; feel: Feel | null; feelFor: string } | null {
  try {
    const r = Native?.read();
    if (!r) return null;
    const feel = r.feel && ['easy', 'right', 'pushed', 'much'].includes(r.feel) ? (r.feel as Feel) : null;
    return { endsAt: r.endsAt, totalSec: r.totalSec, feel, feelFor: r.feelFor ?? '' };
  } catch {
    return null;
  }
}

/** Rest over while Lift is open: a ding, but only with headphones in (it would play even on silent). */
export function dingIfHeadphones() {
  try {
    if (Native?.headphones?.()) Native.ding().catch(() => {});
  } catch {}
}

/** Tell the native side where the push server is and Lift's key. An empty key turns push off. */
export function configurePush(url: string, key: string, device: string) {
  try {
    Native?.configurePush?.(url, key, device);
  } catch {}
}

/** The last thing Lift sent the push server, for Setup. */
export function pushStatus(): { sent: string; at: number; hasToken: boolean } | null {
  try {
    return Native?.pushStatus?.() ?? null;
  } catch {
    return null;
  }
}

// ---------------- iCloud backup ----------------

export const icloud = {
  available(): boolean {
    try {
      return !!Native?.icloudAvailable?.();
    } catch {
      return false;
    }
  },
  async write(name: string, text: string): Promise<string> {
    if (!Native?.icloudWrite) return 'Not in this build';
    try {
      return await Native.icloudWrite(name, text);
    } catch (e: any) {
      return `Couldn't save: ${e?.message ?? e}`;
    }
  },
  async read(name: string): Promise<string | null> {
    if (!Native?.icloudRead) return null;
    try {
      return await Native.icloudRead(name);
    } catch {
      return null;
    }
  },
};
