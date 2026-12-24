// The plateau coach: spots an exercise that has stopped moving, says why in plain words, and offers
// a fix. Plain functions, tested in Node.
//
// What it's built on:
// - Stalls are normal for trained lifters. Progression (ACSM 2009 position stand) adds load once
//   you beat the top of your range; when that stops happening for a few sessions, something
//   needs to change.
// - Deloads: a short period of less training stress to shed fatigue (Bell et al. 2023, Delphi
//   consensus of strength coaches). Coaches agreed on cutting volume (fewer sets) and stopping
//   further from failure, with load allowed to stay fairly high, for about a week. A full week
//   off (Coleman et al. 2024) cost a little strength, so Lift's lighter week keeps you training.
// - Exercise variation: changing an exercise now and then, in a planned way, can help growth and
//   strength (Kassiano et al. 2022), while swapping too often may hurt. So a swap is for a few
//   weeks, not every session.
// - Reps in reserve (Zourdos et al. 2016; Helms et al. 2016): how many more reps you could have
//   done. Lift's faces map onto it, so two hard faces in the last three sessions read as fatigue.
import { est1RM } from './logic';
import { rangeOf, type Session } from './plan';
import type { CoachState, Exercise, Feel, WeightKind } from './types';

export type { CoachChoice, CoachState } from './types';

/** Sessions without a new best before the coach speaks up. */
export const PLATEAU_SESSIONS = 3;
/** History needed first: the stalled sessions plus at least this many before them. */
export const PLATEAU_BEFORE = 2;
/** A lighter week is this many sessions of the exercise (about a week at 2× a week). */
export const LIGHT_SESSIONS = 2;
/** Lighter week load: about 90% of your working weight. */
export const LIGHT_SHARE = 0.9;
/** A new best must beat the old one by more than this (day-to-day noise in estimated 1RM). */
const NOISE = 0.01;

export type Plateau = {
  /** Sessions in a row without a new best (3 or more). */
  sessions: number;
  /** "110 lb", "12 reps", "30 lb of help": where you're stuck. */
  at: string;
  /** The faces of the stalled sessions, oldest first (off days show as 'off'). */
  faces: (Feel | 'off')[];
  /** Two or more hard faces or off days among them: likely tired, not weak. */
  tired: boolean;
  /** What Lift suggests first. */
  suggest: 'light' | 'swap';
  /** What did go up since you started: "+20 lb since Nov 3", or null. */
  win: string | null;
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const short = (ms: number) => `${MONTHS[new Date(ms).getMonth()]} ${new Date(ms).getDate()}`;
const fmt = (n: number) => String(Math.round(n * 10) / 10);

/** How good a session was, as one number to compare: best est. 1RM, most reps, or least help. */
export function scoreOf(s: Pick<Session, 'sets'>, kind: WeightKind) {
  if (kind === 'bodyweight') return Math.max(...s.sets.map((x) => x.reps));
  if (kind === 'assisted') return Math.max(...s.sets.map((x) => x.weight * 1000 + x.reps));
  return Math.max(...s.sets.map((x) => est1RM(x)));
}

const beat = (a: number, b: number, kind: WeightKind) => (kind === 'weights' ? a > b * (1 + NOISE) : a > b);

/** The sessions of a lighter week: the first two at or after it was chosen. */
export function lightSessions(sessions: Session[], coach?: CoachState | null) {
  if (coach?.choice !== 'light') return [] as Session[];
  return sessions.filter((s) => s.at >= coach.at).slice(-LIGHT_SESSIONS);
}

/** Which lighter-week session today is ({ session: 1, of: 2 }), or null when it's over or not chosen. */
export function lightWeekFor(sessions: Session[], coach?: CoachState | null) {
  if (coach?.choice !== 'light') return null;
  const done = sessions.filter((s) => s.at >= coach.at).length;
  return done < LIGHT_SESSIONS ? { session: done + 1, of: LIGHT_SESSIONS } : null;
}

/** True for the first session after a lighter week: time to aim past the old best. */
export function backFromLight(sessions: Session[], coach?: CoachState | null) {
  return coach?.choice === 'light' && sessions.filter((s) => s.at >= coach.at).length === LIGHT_SESSIONS;
}

/**
 * A plateau, or null. sessions are newest first. Only sessions after the coach last spoke (and
 * after a lighter week) count toward a new plateau, so it never nags twice about the same stall.
 */
export function detectPlateau(exercise: Pick<Exercise, 'kind' | 'muscle'> | undefined, sessions: Session[], coach?: CoachState | null): Plateau | null {
  if (!exercise || exercise.muscle === 'cardio') return null;
  const kind = exercise.kind ?? 'weights';
  const light = new Set(lightSessions(sessions, coach));
  const since = coach?.at ?? -Infinity;
  if (lightWeekFor(sessions, coach)) return null;
  // Newest sessions after the coach's last word, lighter-week sessions left out.
  const recent = sessions.filter((s) => s.at >= since && !light.has(s) && !s.partial);
  if (recent.length < PLATEAU_SESSIONS) return null;
  const all = sessions.filter((s) => !light.has(s) && !s.partial);
  // Count back from today: sessions in a row that didn't beat the best before them.
  let run = 0;
  for (let i = 0; i < recent.length; i++) {
    const s = recent[i];
    const before = all.filter((x) => x.at < s.at);
    if (before.length < PLATEAU_BEFORE) break;
    const best = Math.max(...before.map((x) => scoreOf(x, kind)));
    if (beat(scoreOf(s, kind), best, kind)) break;
    run++;
  }
  if (run < PLATEAU_SESSIONS) return null;
  const stalled = recent.slice(0, run).reverse();
  const last3 = stalled.slice(-PLATEAU_SESSIONS);
  const faces = last3.map((s) => (s.offDay ? 'off' : s.feel));
  const tired = faces.filter((f) => f === 'off' || f === 'pushed' || f === 'much').length >= 2;
  const top = (s: Session) => Math.max(...s.sets.map((x) => (kind === 'bodyweight' ? x.reps : x.weight)));
  const stuck = Math.max(...stalled.map(top));
  const at = kind === 'bodyweight' ? `${stuck} reps` : kind === 'assisted' ? (stuck === 0 ? 'no help' : `${fmt(-stuck)} lb of help`) : `${fmt(stuck)} lb`;
  // What went up since the first session: the honest good news.
  const first = sessions[sessions.length - 1];
  const gain = Math.max(...stalled.map(top)) - top(first);
  let win: string | null = null;
  if (gain > 0) win = kind === 'bodyweight' ? `+${gain} reps since ${short(first.at)}` : kind === 'assisted' ? `${fmt(gain)} lb less help since ${short(first.at)}` : `+${fmt(gain)} lb since ${short(first.at)}`;
  return { sessions: run, at, faces, tired, suggest: tired ? 'light' : 'swap', win };
}

/**
 * A lighter week's targets from your normal ones: about a third fewer sets (at least one off when
 * there are 3+), about 90% of the weight (or one step more help), same reps. You stop with 2–3
 * reps left, so it feels easy.
 */
export function lightTargets(exercise: Pick<Exercise, 'kind' | 'repMin' | 'repMax' | 'step'> | undefined, targets: { weight: number; reps: number }[]) {
  if (!targets.length) return targets;
  const { step } = rangeOf(exercise);
  const kind = exercise?.kind ?? 'weights';
  const n = targets.length;
  const keep = n >= 3 ? n - Math.max(1, Math.round(n / 3)) : n;
  const w = Math.max(...targets.map((t) => t.weight));
  let lw = w;
  if (kind === 'weights') {
    lw = Math.floor((w * LIGHT_SHARE) / step + 1e-9) * step;
    if (lw >= w) lw = Math.max(0, w - step);
  } else if (kind === 'assisted') lw = w - step;
  return targets.slice(0, keep).map((t) => ({ weight: kind === 'bodyweight' ? t.weight : lw, reps: kind === 'bodyweight' ? Math.max(1, t.reps - 2) : t.reps }));
}
