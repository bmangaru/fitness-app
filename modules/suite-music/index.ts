import { requireOptionalNativeModule } from 'expo';

/**
 * Music shared across Brian's apps (Commute, Lift…). The native side keeps ONE no-repeat
 * shuffle in the App Group "group.com.brianmangaru.music", so a song heard in one app
 * won't come up in another until every song has played.
 * Keep this folder identical in every app.
 */

export type MusicState = {
  isPlaying: boolean;
  position: number;
  title?: string;
  artist?: string;
  duration?: number;
  /** 1-based place in the no-repeat shuffle, and how many songs are in it. */
  index?: number;
  total?: number;
  artwork?: string;
  playlist?: string;
};

export type MusicAction = 'pause' | 'resume' | 'next' | 'previous';

type NativeModule = {
  musicAuthorize?(): Promise<'authorized' | 'denied' | 'restricted' | 'notDetermined'>;
  musicPlaylists?(): string[];
  musicPlay?(playlist: string, restart: boolean): Promise<MusicState>;
  musicControl?(action: MusicAction): Promise<MusicState>;
  musicState?(includeArtwork: boolean): Promise<MusicState>;
  addListener?(event: string, listener: (e: any) => void): { remove(): void };
};

// Missing in Expo Go (it only exists in your own TestFlight build), so the app still runs there.
const Native = requireOptionalNativeModule<NativeModule>('SuiteMusic');

export const isMusicAvailable = typeof Native?.musicPlay === 'function';

export async function musicAuthorize() {
  if (!Native?.musicAuthorize) return 'denied' as const;
  try {
    return await Native.musicAuthorize();
  } catch {
    return 'denied' as const;
  }
}

export function musicPlaylists(): string[] {
  try {
    return Native?.musicPlaylists?.() ?? [];
  } catch {
    return [];
  }
}

/** Starts the playlist where you left off. Returns an error message instead of throwing. */
export async function musicPlay(playlist: string, restart = false): Promise<{ state?: MusicState; error?: string }> {
  if (!Native?.musicPlay) return { error: 'Music needs the latest TestFlight build.' };
  try {
    return { state: await Native.musicPlay(playlist, restart) };
  } catch (e: any) {
    return { error: e?.message ?? "Couldn't start the music." };
  }
}

export async function musicControl(action: MusicAction) {
  try {
    return (await Native?.musicControl?.(action)) ?? null;
  } catch {
    return null;
  }
}

export async function musicState(includeArtwork = false) {
  try {
    return (await Native?.musicState?.(includeArtwork)) ?? null;
  } catch {
    return null;
  }
}

export function onMusicChange(listener: (s: MusicState) => void) {
  const sub = Native?.addListener?.('onMusicChange', listener);
  return () => sub?.remove();
}
