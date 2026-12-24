import { requireOptionalNativeModule } from 'expo';

/** Where a ride or walk is now, from the native tracker. */
export type RideState = {
  running: boolean;
  kind: 'ride' | 'walk';
  startedAt: number;
  totalSec: number;
  distanceM: number;
  movingSec: number;
  paused: boolean;
  autoPaused: boolean;
  pausedAt?: number;
  climbM: number;
  hasBaro: boolean;
  steps: number;
  /** Steps per minute right now (walks and runs). */
  cadence: number;
  /** How many clean points so far. */
  count: number;
  /** "on", or why the Lock Screen card didn't start. */
  card: string;
  lat?: number;
  lng?: number;
  /** m/s */
  speed?: number;
};

/** [lat, lng, time ms, altitude m, speed m/s] */
export type RawPoint = [number, number, number, number, number];

export type RideWeather = {
  tempF: number;
  windMph: number;
  condition: string;
  symbol: string;
  /** When rain starts in the next 3 hours (ms), if it does. */
  rainAt?: number;
  attributionLogo?: string;
  attributionUrl?: string;
};

type NativeModule = {
  start(kind: string): Promise<string>;
  pause(): Promise<void>;
  resume(): Promise<void>;
  state(): RideState;
  points(from: number): RawPoint[];
  finish(): Promise<RideState & { points: RawPoint[] }>;
  cancel(): Promise<void>;
  isActivityEnabled(): boolean;
  weather(lat: number, lng: number): Promise<RideWeather>;
};

const Native = requireOptionalNativeModule<NativeModule>('LiftRide');

/** False in Expo Go and on builds before 1.6.0. */
export const isRideAvailable = !!Native;

export const ride = {
  start: (kind: 'ride' | 'walk') => Native?.start(kind) ?? Promise.resolve('not in this build'),
  pause: () => Native?.pause() ?? Promise.resolve(),
  resume: () => Native?.resume() ?? Promise.resolve(),
  state: (): RideState | null => {
    try {
      return Native?.state() ?? null;
    } catch {
      return null;
    }
  },
  points: (from: number): RawPoint[] => {
    try {
      return Native?.points(from) ?? [];
    } catch {
      return [];
    }
  },
  finish: () => Native?.finish() ?? Promise.resolve(null),
  cancel: () => Native?.cancel() ?? Promise.resolve(),
  weather: async (lat: number, lng: number): Promise<RideWeather | null> => {
    try {
      return (await Native?.weather(lat, lng)) ?? null;
    } catch {
      return null;
    }
  },
};
