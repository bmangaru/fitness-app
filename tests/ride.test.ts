import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bestBefore, bestEffort, calories, outdoorPoints, elevationProfile, levels, metersBetween, M_PER_MI, paceClock, splits, splitSize, summarize, toTrack, trackMiles, weightStale } from '../src/ride.ts';
import type { TrackPoint } from '../src/types.ts';

const DEG_PER_M = 1 / 111195;

/** A straight track north: one point every `stepM` metres, at `mps` metres a second (or a list of speeds per mile). */
function line(totalM: number, stepM: number, mps: (m: number) => number, alt: (m: number) => number = () => 30): [number, number, number, number, number][] {
  const out: [number, number, number, number, number][] = [];
  let t = 0;
  for (let m = 0; m <= totalM + 1e-6; m += stepM) {
    if (m > 0) t += (stepM / mps(m)) * 1000;
    out.push([40 + m * DEG_PER_M, -74, 1_000_000 + t, alt(m), mps(m)]);
  }
  return out;
}

test('Distance: haversine and the thinned track agree', () => {
  assert.ok(Math.abs(metersBetween(40, -74, 40 + 1000 * DEG_PER_M, -74) - 1000) < 1);
  const raw = line(3 * M_PER_MI, 5, () => 6);
  const track = toTrack(raw, 1_000_000);
  // About one point every 10 m.
  assert.ok(track.length > 450 && track.length < 520);
  assert.ok(Math.abs(trackMiles(track) - 3) < 0.01);
  assert.equal(track[0][2], 0);
  assert.ok(Math.abs(track[1][4] - 13.4) < 0.1); // 6 m/s ≈ 13.4 mph
});

test('Split size changes with distance: ¼ mile, ½ mile, 1 mile', () => {
  assert.equal(splitSize(2.1), 0.25);
  assert.equal(splitSize(4), 0.5);
  assert.equal(splitSize(12.4), 1);
});

test('Splits: moving time per split, pace and speed', () => {
  // 2 miles walking at 1.4 m/s, then faster (1.6 m/s) for the second mile.
  const raw = line(2 * M_PER_MI, 10, (m) => (m <= M_PER_MI ? 1.4 : 1.6));
  const s = splits(toTrack(raw, 1_000_000), 'walk');
  assert.equal(s.length, 8); // ¼ mile each
  assert.ok(Math.abs(s[0].secPerMi - M_PER_MI / 1.4) < 3);
  assert.ok(s[7].mph > s[0].mph);
  // A ride's splits are miles.
  const rideRaw = line(12 * M_PER_MI, 10, () => 6);
  assert.equal(splits(toTrack(rideRaw, 1_000_000), 'ride').length, 12);
});

test('Stops don\'t count as moving time', () => {
  const raw = line(M_PER_MI, 10, () => 1.4);
  // Stand still for 5 minutes halfway: same place, time jumps.
  const half = Math.floor(raw.length / 2);
  const shifted = raw.map((p, i) => (i > half ? ([p[0], p[1], p[2] + 300_000, p[3], p[4]] as typeof p) : p));
  const s = splits(toTrack(shifted, 1_000_000), 'walk', 1);
  assert.equal(s.length, 1);
  assert.ok(Math.abs(s[0].sec - M_PER_MI / 1.4) < 40);
});

test('Best efforts: fastest mile anywhere, and none when the outing is too short', () => {
  // 3 miles: the middle mile is fastest.
  const raw = line(3 * M_PER_MI, 10, (m) => (m > M_PER_MI && m <= 2 * M_PER_MI ? 2 : 1.4));
  const track = toTrack(raw, 1_000_000);
  const mile = bestEffort(track, 'walk', 1)!;
  assert.ok(Math.abs(mile - M_PER_MI / 2) < 15);
  assert.equal(bestEffort(track, 'walk', 3.10686), null);
});

test('Elevation profile, levels and the highest point', () => {
  const raw = line(M_PER_MI, 10, () => 6, (m) => 50 + (m < 800 ? m / 10 : (1600 - m) / 10));
  const track = toTrack(raw, 1_000_000);
  const prof = elevationProfile(track);
  assert.equal(prof.length, track.length);
  const high = Math.max(...prof.map((p) => p.ft));
  assert.ok(Math.abs(high - 130 * 3.28084) < 5);
  assert.deepEqual(levels([1, 2, 3, 4, 5]), [0, 1, 2, 3, 4]);
  assert.deepEqual(levels([3, 3]), [2, 2]);
});

test('Calories need a weight; pace clock; stale weight after 60 days', () => {
  assert.equal(calories('ride', null, 3600, 13), undefined);
  assert.equal(calories('ride', 180, 3600, 13), Math.round(8 * (180 / 2.20462)));
  assert.equal(paceClock(1136), '18:56');
  assert.equal(paceClock(0), '—');
  const now = 100 * 86_400_000;
  assert.equal(weightStale({ weightLb: 178, weightAt: now - 61 * 86_400_000 }, now), true);
  assert.equal(weightStale({ weightLb: 178, weightAt: now - 10 * 86_400_000 }, now), false);
  assert.equal(weightStale({ weightLb: null, weightAt: null }, now), false);
});

test('Summary from the tracker: miles, average, steps and cadence for a walk', () => {
  const raw = line(2 * M_PER_MI, 10, () => 1.4);
  const o = summarize('walk', raw, { startedAt: 1_000_000, totalSec: 2400, movingSec: 2300, distanceM: 2 * M_PER_MI, climbM: 10, steps: 4300 }, 178, { tempF: 38, windMph: 4, condition: 'Clear' });
  assert.equal(o.miles, 2);
  assert.ok(Math.abs(o.avgMph - 2 / (2300 / 3600)) < 0.1);
  assert.equal(o.steps, 4300);
  assert.equal(o.cadence, Math.round(4300 / (2300 / 60)));
  assert.equal(o.climbFt, 33);
  assert.ok((o.calories ?? 0) > 0);
  assert.equal(o.weather?.tempF, 38);
  const r = summarize('ride', raw, { startedAt: 1_000_000, totalSec: 600, movingSec: 600, distanceM: 2 * M_PER_MI, climbM: 0, steps: 0 }, null);
  assert.equal(r.steps, undefined);
  assert.equal(r.calories, undefined);
  const t: TrackPoint[] = r.track;
  assert.ok(t.length > 10);
});

test('Best before and Progress points use only the same kind, before this outing', () => {
  const fast = toTrack(line(1.2 * M_PER_MI, 10, () => 6), 1_000_000);
  const slow = toTrack(line(1.2 * M_PER_MI, 10, () => 4), 1_000_000);
  const o = (track: TrackPoint[], kind: 'ride' | 'walk') => ({ kind, miles: 1.2, movingSec: 1, totalSec: 1, climbFt: 0, highFt: null, avgMph: 1, topMph: 1, track });
  const ws = [
    { startedAt: 300, finishedAt: 301, outdoor: o(fast, 'ride') },
    { startedAt: 200, finishedAt: 201, outdoor: o(slow, 'ride') },
    { startedAt: 100, finishedAt: 101, outdoor: o(fast, 'walk') },
  ];
  const b = bestBefore(ws, 'ride', 1, 300)!;
  assert.ok(Math.abs(b - M_PER_MI / 4) < 10);
  assert.equal(bestBefore(ws, 'ride', 1, 150), null);
  assert.deepEqual(outdoorPoints(ws, 'ride').map((p) => p.at), [200, 300]);
});
