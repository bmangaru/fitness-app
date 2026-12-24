// Rides and walks: the math behind the done screen, the charts and Progress. Plain functions,
// tested in Node. The native tracker only collects clean points; everything shown is worked out here.
import type { Outdoor, OutdoorKind, Settings, TrackPoint } from './types';

export const M_PER_MI = 1609.344;
const FT_PER_M = 3.28084;
const MPH_PER_MPS = 2.23694;

/** Moving: faster than 1.5 m/s on a ride, 0.5 m/s walking (same as the native tracker). */
export const moveMps = (kind: OutdoorKind) => (kind === 'ride' ? 1.5 : 0.5);

/** Metres between two points (haversine). */
export function metersBetween(lat1: number, lng1: number, lat2: number, lng2: number) {
  const R = 6371008.8;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLng = rad(lng2 - lng1);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * The tracker's points ([lat, lng, ms, altitude m, speed m/s]) as the saved route: one point
 * about every 10 m, times in seconds from the start, altitude in feet, speed in mph. The last
 * point is always kept.
 */
export function toTrack(raw: [number, number, number, number, number][], startMs: number, spacingM = 10): TrackPoint[] {
  const out: TrackPoint[] = [];
  let lastKept: [number, number] | null = null;
  raw.forEach((p, i) => {
    const far = !lastKept || metersBetween(lastKept[0], lastKept[1], p[0], p[1]) >= spacingM;
    if (far || i === raw.length - 1) {
      out.push([round(p[0], 6), round(p[1], 6), round((p[2] - startMs) / 1000, 1), round(p[3] * FT_PER_M, 1), round(p[4] * MPH_PER_MPS, 1)]);
      lastKept = [p[0], p[1]];
    }
  });
  return out;
}

const round = (n: number, d: number) => Math.round(n * 10 ** d) / 10 ** d;

type Seg = { mi: number; sec: number; moving: boolean };

/** Each step between two points: miles, seconds, and whether you were moving. */
function segments(track: TrackPoint[], kind: OutdoorKind): Seg[] {
  const out: Seg[] = [];
  for (let i = 1; i < track.length; i++) {
    const a = track[i - 1];
    const b = track[i];
    const m = metersBetween(a[0], a[1], b[0], b[1]);
    const dt = Math.max(0, b[2] - a[2]);
    const moving = dt > 0 && m / dt >= moveMps(kind);
    out.push({ mi: m / M_PER_MI, sec: moving ? Math.min(dt, 30) : 0, moving });
  }
  return out;
}

export function trackMiles(track: TrackPoint[], kind: OutdoorKind = 'ride') {
  return segments(track, kind).reduce((n, s) => n + s.mi, 0);
}

/** How long each split is: ¼ mile under 3 miles, ½ mile up to 6, then 1 mile. */
export function splitSize(miles: number) {
  return miles < 3 ? 0.25 : miles < 6 ? 0.5 : 1;
}

export type Split = { n: number; endMi: number; sec: number; secPerMi: number; mph: number };

/** Splits of `size` miles: moving time for each, as pace (sec per mile) and speed (mph). A short last one is kept if it's at least a third of a split. */
export function splits(track: TrackPoint[], kind: OutdoorKind, size = splitSize(trackMiles(track, kind))): Split[] {
  const out: Split[] = [];
  let mi = 0;
  let sec = 0;
  let from = 0;
  const push = (len: number) => {
    if (len <= 0 || sec <= 0) return;
    out.push({ n: out.length + 1, endMi: round(from + len, 2), sec: round(sec, 1), secPerMi: sec / len, mph: len / (sec / 3600) });
  };
  for (const s of segments(track, kind)) {
    let left = s.mi;
    let leftSec = s.sec;
    while (mi + left >= size) {
      const take = size - mi;
      const share = left > 0 ? take / left : 0;
      sec += leftSec * share;
      push(size);
      from += size;
      left -= take;
      leftSec -= leftSec * share;
      mi = 0;
      sec = 0;
    }
    mi += left;
    sec += leftSec;
  }
  if (mi >= size / 3) push(mi);
  return out;
}

/** The fastest stretch of `miles` anywhere in the outing, as moving seconds, or null if it's shorter. */
export function bestEffort(track: TrackPoint[], kind: OutdoorKind, miles: number): number | null {
  const segs = segments(track, kind);
  const dist = [0];
  const time = [0];
  for (const s of segs) {
    dist.push(dist[dist.length - 1] + s.mi);
    time.push(time[time.length - 1] + s.sec);
  }
  if (dist[dist.length - 1] < miles) return null;
  let best = Infinity;
  let i = 0;
  for (let j = 1; j < dist.length; j++) {
    while (i + 1 < j && dist[j] - dist[i + 1] >= miles) i++;
    const d = dist[j] - dist[i];
    if (d >= miles && d > 0) best = Math.min(best, ((time[j] - time[i]) * miles) / d);
  }
  return Number.isFinite(best) && best > 0 ? round(best, 1) : null;
}

/** Fastest mile, 5K and 10K: the ones the outing was long enough for. */
export const EFFORTS = [
  { key: 'mile', label: 'Fastest mile', miles: 1 },
  { key: '5k', label: '5K', miles: 3.10686 },
  { key: '10k', label: '10K', miles: 6.21371 },
] as const;

/** The elevation profile: [miles from the start, feet] for each point. */
export function elevationProfile(track: TrackPoint[]) {
  const out: { mi: number; ft: number }[] = [];
  let mi = 0;
  track.forEach((p, i) => {
    if (i) mi += metersBetween(track[i - 1][0], track[i - 1][1], p[0], p[1]) / M_PER_MI;
    out.push({ mi, ft: p[3] });
  });
  return out;
}

/**
 * Colour levels 0–4 for each step of the route: by speed (0 slowest, 4 fastest) or by height
 * (0 lowest, 4 highest), relative to this outing, so the map and chart always use the full scale.
 */
export function levels(values: number[]): number[] {
  if (!values.length) return [];
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  if (hi - lo < 1e-9) return values.map(() => 2);
  return values.map((v) => Math.min(4, Math.floor(((v - lo) / (hi - lo)) * 5)));
}

/** Per-step speed (mph) for colouring the route: the average of each step's two points. */
export function stepSpeeds(track: TrackPoint[]) {
  return track.slice(1).map((p, i) => (p[4] + track[i][4]) / 2);
}

/** Per-step height (ft) for colouring the route by elevation. */
export function stepHeights(track: TrackPoint[]) {
  return track.slice(1).map((p, i) => (p[3] + track[i][3]) / 2);
}

/**
 * Calories from MET values (Compendium of Physical Activities, Ainsworth et al. 2011):
 * kcal = MET × kg × hours of moving time. A rough estimate, which is all calories ever are.
 */
export function metFor(kind: OutdoorKind, mph: number) {
  if (kind === 'ride') return mph < 10 ? 4 : mph < 12 ? 6.8 : mph < 14 ? 8 : mph < 16 ? 10 : 12;
  if (mph < 2.5) return 2.8;
  if (mph < 3.5) return 3.5;
  if (mph < 4) return 4.3;
  if (mph < 5) return 6; // brisk walk / easy jog
  return mph < 6 ? 8.3 : mph < 7 ? 9.8 : 11;
}

export function calories(kind: OutdoorKind, weightLb: number | null | undefined, movingSec: number, avgMph: number) {
  if (!weightLb || movingSec <= 0) return undefined;
  return Math.round(metFor(kind, avgMph) * (weightLb / 2.20462) * (movingSec / 3600));
}

/** "18:56" for a pace in seconds per mile. */
export function paceClock(secPerMi: number) {
  if (!Number.isFinite(secPerMi) || secPerMi <= 0) return '—';
  const s = Math.round(secPerMi);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Ask "Still 178 lb?" when the weight is set but hasn't been touched in 60 days. */
export function weightStale(settings: Pick<Settings, 'weightLb' | 'weightAt'>, now = Date.now()) {
  return !!settings.weightLb && (!settings.weightAt || now - settings.weightAt > 60 * 86_400_000);
}

/** Everything the done screen and History need, from the tracker's result. */
export function summarize(
  kind: OutdoorKind,
  raw: [number, number, number, number, number][],
  r: { startedAt: number; totalSec: number; movingSec: number; distanceM: number; climbM: number; steps: number },
  weightLb: number | null | undefined,
  weather?: Outdoor['weather'],
): Outdoor {
  const track = toTrack(raw, r.startedAt);
  const miles = r.distanceM / M_PER_MI;
  const avgMph = r.movingSec > 0 ? miles / (r.movingSec / 3600) : 0;
  // Top speed from the GPS speeds, ignoring one-point spikes: the second-highest step.
  const speeds = stepSpeeds(track).sort((a, b) => b - a);
  const topMph = speeds.length > 1 ? speeds[1] : speeds[0] ?? 0;
  const heights = track.map((p) => p[3]).filter((h) => Number.isFinite(h));
  const out: Outdoor = {
    kind,
    miles: round(miles, 2),
    movingSec: Math.round(r.movingSec),
    totalSec: Math.round(r.totalSec),
    climbFt: Math.round(r.climbM * FT_PER_M),
    highFt: heights.length ? Math.round(Math.max(...heights)) : null,
    avgMph: round(avgMph, 1),
    topMph: round(topMph, 1),
    track,
  };
  if (kind === 'walk' && r.steps > 0) {
    out.steps = r.steps;
    out.cadence = r.movingSec > 0 ? Math.round(r.steps / (r.movingSec / 60)) : undefined;
  }
  const cal = calories(kind, weightLb, r.movingSec, avgMph);
  if (cal != null) out.calories = cal;
  if (weather) out.weather = weather;
  return out;
}

/** Your best time for a distance before this outing (same kind), for the PR tags. */
export function bestBefore(workouts: { startedAt: number; finishedAt: number | null; outdoor?: Outdoor }[], kind: OutdoorKind, miles: number, before: number) {
  let best: number | null = null;
  for (const w of workouts) {
    if (!w.outdoor || w.outdoor.kind !== kind || w.finishedAt == null || w.startedAt >= before) continue;
    const t = bestEffort(w.outdoor.track, kind, miles);
    if (t != null && (best == null || t < best)) best = t;
  }
  return best;
}

/** Every finished ride (or walk), oldest first, for the Progress chart. */
export function outdoorPoints(workouts: { startedAt: number; finishedAt: number | null; outdoor?: Outdoor }[], kind: OutdoorKind) {
  return workouts
    .filter((w) => w.finishedAt != null && w.outdoor?.kind === kind)
    .map((w) => ({ at: w.startedAt, o: w.outdoor as Outdoor }))
    .sort((a, b) => a.at - b.at);
}
