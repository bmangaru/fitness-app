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
  /** The line shown after each answer: "next time Chest Press 110 × 11" */
  lines: Record<Feel, string>;
};

/** The rest countdown on the Lock Screen. Missing in Expo Go, so every call is optional. */
type NativeModule = {
  start(infoJson: string, body: string, endsAtMs: number, totalSec: number): Promise<void>;
  update(endsAtMs: number, totalSec: number): Promise<void>;
  answer(feel: string): Promise<void>;
  end(): Promise<void>;
  read(): { endsAt: number; totalSec: number; feel?: string; feelFor?: string };
  isEnabled(): boolean;
};

const Native = requireOptionalNativeModule<NativeModule>('LiftRest');

export const isLiveRestAvailable = !!Native;

export function startLiveRest(info: LiveInfo, body: string, endsAtMs: number, totalSec: number) {
  Native?.start(JSON.stringify(info), body, endsAtMs, totalSec).catch(() => {});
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
