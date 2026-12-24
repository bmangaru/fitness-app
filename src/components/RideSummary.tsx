import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { Image, Linking, Pressable, Text, View } from 'react-native';
import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg';
import type { RideWeather } from '../../modules/lift-ride';
import { clock, fmt } from '../logic';
import { bestBefore, bestEffort, EFFORTS, elevationProfile, levels, paceClock, splits, splitSize, stepHeights, stepSpeeds } from '../ride';
import { useData } from '../store';
import { C } from '../theme';
import type { Outdoor } from '../types';
import RouteMap, { ColorScale, HEIGHT_COLORS, SPEED_COLORS } from './RouteMap';
import { Card, SectionLabel } from './ui';

type Mode = 'speed' | 'elevation';

/**
 * A finished ride or walk: Speed (Pace for walks) / Elevation at the top switches both the map's
 * colours and the chart. Then the PR banner, the stats and, for walks, best efforts. Used right
 * after Finish and when you open it from History.
 */
export default function RideSummary({ o, startedAt }: { o: Outdoor; startedAt: number }) {
  const { data } = useData();
  const [mode, setMode] = useState<Mode>('speed');
  const walk = o.kind === 'walk';
  const coords = useMemo(() => o.track.map((p) => ({ latitude: p[0], longitude: p[1] })), [o.track]);
  const speedLv = useMemo(() => levels(stepSpeeds(o.track)), [o.track]);
  const heightLv = useMemo(() => levels(stepHeights(o.track)), [o.track]);
  const sp = useMemo(() => splits(o.track, o.kind), [o.track, o.kind]);
  const size = splitSize(o.miles);
  const mile = useMemo(() => bestEffort(o.track, o.kind, 1), [o.track, o.kind]);
  const oldMile = useMemo(() => bestBefore(data.workouts, o.kind, 1, startedAt), [data.workouts, o.kind, startedAt]);

  const palette = mode === 'speed' ? SPEED_COLORS : HEIGHT_COLORS;
  const sizeText = size === 1 ? 'each mile' : size === 0.5 ? 'every ½ mile' : 'every ¼ mile';

  return (
    <View style={{ gap: 14 }}>
      {/* Speed / Elevation */}
      <View style={{ flexDirection: 'row', padding: 3, borderRadius: 13, backgroundColor: C.card }} accessibilityRole="tablist">
        {(['speed', 'elevation'] as Mode[]).map((m) => {
          const on = mode === m;
          return (
            <Pressable key={m} onPress={() => setMode(m)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={{ flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 10, backgroundColor: on ? C.blue : 'transparent' }}>
              <Text style={{ color: on ? C.bg : C.faint, fontSize: 14, fontWeight: '700' }}>{m === 'speed' ? (walk ? 'Pace' : 'Speed') : 'Elevation'}</Text>
            </Pressable>
          );
        })}
      </View>

      <View style={{ gap: 8 }}>
        <RouteMap coords={coords} levels={mode === 'speed' ? speedLv : heightLv} palette={palette} height={200} finished />
        <ColorScale left={mode === 'speed' ? 'Slower' : 'Lower'} right={mode === 'speed' ? 'Faster' : 'Higher'} palette={palette} />
      </View>

      <Card style={{ padding: 14, gap: 6 }}>
        {mode === 'speed' ? (
          sp.length >= 2 ? (
            <>
              <ChartHead
                left={walk ? `Pace ${sizeText}` : `Speed ${sizeText}`}
                right={(() => {
                  const f = sp.reduce((a, b) => (b.mph > a.mph ? b : a));
                  return walk ? `Fastest ${paceClock(f.secPerMi)} /mi` : `Fastest ${paceClock(f.sec)} · ${size === 1 ? 'mile' : 'split'} ${f.n}`;
                })()}
                rightColor={SPEED_COLORS[4]}
              />
              <ColorChart
                values={sp.map((s) => s.mph)}
                palette={SPEED_COLORS}
                best={sp.reduce((bi, s, i) => (s.mph > sp[bi].mph ? i : bi), 0)}
                bestLabel={(i) => (walk ? paceClock(sp[i].secPerMi) : paceClock(sp[i].sec))}
                avg={o.avgMph}
                xLabels={axis(o.miles)}
                label={`${walk ? 'Pace' : 'Speed'} chart, ${sp.length} splits`}
              />
              <ChartFoot left="Higher = faster" right={walk ? `Avg ${paceClock(3600 / Math.max(o.avgMph, 0.01))} / mile` : `Avg ${fmt(o.avgMph)} mph`} />
            </>
          ) : (
            <Text style={{ color: C.sub, fontSize: 14 }}>Too short for splits.</Text>
          )
        ) : (
          (() => {
            const prof = sample(elevationProfile(o.track), 60);
            if (prof.length < 2 || o.highFt == null) return <Text style={{ color: C.sub, fontSize: 14 }}>No elevation for this one.</Text>;
            const hi = prof.reduce((bi, p, i) => (p.ft > prof[bi].ft ? i : bi), 0);
            return (
              <>
                <ChartHead left={`${fmt(o.climbFt)} ft climbed`} right={`Highest ${fmt(o.highFt)} ft`} rightColor={HEIGHT_COLORS[4]} />
                <ColorChart values={prof.map((p) => p.ft)} palette={HEIGHT_COLORS} best={hi} bestLabel={() => `${Math.round(prof[hi].ft)} ft`} fill xLabels={axis(o.miles)} label="Elevation chart" />
              </>
            );
          })()
        )}
      </Card>

      {mode === 'speed' && mile != null && oldMile != null && mile < oldMile ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 14, backgroundColor: '#33300F', borderWidth: 1, borderColor: '#5A5218' }}>
          <Text style={prTag}>PR</Text>
          <Text style={{ color: '#FFF3C4', fontSize: 14 }}>
            <Text style={{ fontWeight: '800' }}>New best mile: {paceClock(mile)}</Text> (old best {paceClock(oldMile)})
          </Text>
        </View>
      ) : null}

      <Card style={{ padding: 14, gap: 12 }}>
        <View style={{ flexDirection: 'row' }}>
          <Big v={fmt(o.miles)} u="mi" l="Distance" />
          <Big v={clock(o.movingSec)} l="Moving" />
          {walk ? <Big v={paceClock(3600 / Math.max(o.avgMph, 0.01))} u="/mi" l="Avg pace" c={C.blue} /> : <Big v={fmt(o.climbFt)} u="ft" l="Climb" />}
        </View>
        {walk ? (
          <>
            {o.steps ? (
              <View style={{ flexDirection: 'row' }}>
                <Big v={o.steps.toLocaleString('en-US')} l="Steps" />
                <Big v={o.cadence ? String(o.cadence) : '—'} u="spm" l="Cadence" />
                <Big v={o.steps ? fmt((o.miles * 5280) / o.steps) : '—'} u="ft" l="Stride" />
              </View>
            ) : null}
            <View style={{ flexDirection: 'row' }}>
              <Big v={fmt(o.climbFt)} u="ft" l="Climb" />
              <Big v={o.calories != null ? String(o.calories) : '—'} u={o.calories != null ? 'cal' : ''} l="Calories" />
              <Big v={clock(o.totalSec)} l="Total" />
            </View>
          </>
        ) : (
          <>
            <View style={{ flexDirection: 'row' }}>
              <Big v={fmt(o.avgMph)} u="mph" l="Avg speed" c={C.blue} />
              <Big v={fmt(o.topMph)} u="mph" l="Top speed" />
              <Big v={o.calories != null ? String(o.calories) : '—'} u={o.calories != null ? 'cal' : ''} l="Calories" />
            </View>
            <Text style={{ color: '#6B7482', fontSize: 12 }}>{clock(o.totalSec)} total, including stops</Text>
          </>
        )}
        {o.calories == null ? <Text style={{ color: '#6B7482', fontSize: 12 }}>Add your weight in Setup to see calories.</Text> : null}
      </Card>

      {walk ? (
        <View style={{ gap: 8 }}>
          <SectionLabel>Best efforts</SectionLabel>
          <Card style={{ paddingHorizontal: 14, paddingVertical: 4 }}>
            {EFFORTS.map((e, i) => {
              const t = bestEffort(o.track, o.kind, e.miles);
              const old = t != null ? bestBefore(data.workouts, o.kind, e.miles, startedAt) : null;
              return (
                <View key={e.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderTopWidth: i ? 0.5 : 0, borderTopColor: C.line }}>
                  <Text style={{ flex: 1, color: C.text, fontSize: 15, fontWeight: '600' }}>{e.label}</Text>
                  {t != null ? (
                    <>
                      <Text style={{ color: C.text, fontSize: 15, fontWeight: '800' }}>{clock(t)}</Text>
                      {old == null || t < old ? <Text style={prTag}>PR</Text> : <View style={{ width: 24 }} />}
                    </>
                  ) : (
                    <Text style={{ color: '#6B7482', fontSize: 12 }}>needs {fmt(e.miles)} mi</Text>
                  )}
                </View>
              );
            })}
          </Card>
        </View>
      ) : null}
    </View>
  );
}

const prTag = { color: C.bg, backgroundColor: '#FFD34D', fontSize: 10, fontWeight: '900' as const, paddingHorizontal: 5, paddingVertical: 1, borderRadius: 5, overflow: 'hidden' as const };

function Big({ v, u, l, c = C.text }: { v: string; u?: string; l: string; c?: string }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={{ color: c, fontSize: 21, fontWeight: '800' }} numberOfLines={1} adjustsFontSizeToFit>
        {v}
        {u ? <Text style={{ color: C.sub, fontSize: 13, fontWeight: '600' }}> {u}</Text> : null}
      </Text>
      <Text style={{ color: C.sub, fontSize: 11, fontWeight: '800', letterSpacing: 0.6 }}>{l.toUpperCase()}</Text>
    </View>
  );
}

function ChartHead({ left, right, rightColor }: { left: string; right: string; rightColor: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
      <Text style={{ color: C.sub, fontSize: 12 }}>{left}</Text>
      <Text style={{ color: rightColor, fontSize: 12, fontWeight: '700' }}>{right}</Text>
    </View>
  );
}

function ChartFoot({ left, right }: { left: string; right: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 }}>
      <Text style={{ color: '#6B7482', fontSize: 12 }}>{left}</Text>
      <Text style={{ color: '#6B7482', fontSize: 12 }}>{right}</Text>
    </View>
  );
}

/** 0 … total miles, five labels under a chart. */
function axis(miles: number) {
  const f = (n: number) => (miles < 3 ? String(Math.round(n * 4) / 4) : String(Math.round(n)));
  return [0, 0.25, 0.5, 0.75, 1].map((k, i) => (i === 4 ? `${fmt(miles)} mi` : f(miles * k)));
}

/** At most n points, evenly picked (always keeping the last). */
function sample<T>(xs: T[], n: number): T[] {
  if (xs.length <= n) return xs;
  return Array.from({ length: n }, (_, i) => xs[Math.round((i * (xs.length - 1)) / (n - 1))]);
}

/**
 * A line chart whose colour follows the value (same palette as the map): each step is coloured by
 * its height on the chart. Optional dashed average line, a labelled best point, and a soft fill.
 */
export function ColorChart({ values, palette, best, bestLabel, avg, fill = false, xLabels, label }: { values: number[]; palette: string[]; best?: number; bestLabel?: (i: number) => string; avg?: number; fill?: boolean; xLabels: string[]; label: string }) {
  const [w, setW] = useState(0);
  const h = 130;
  const lo0 = Math.min(...values, avg ?? Infinity);
  const hi0 = Math.max(...values, avg ?? -Infinity);
  const pad = (hi0 - lo0) * 0.12 || 1;
  const lo = lo0 - pad;
  const hi = hi0 + pad;
  const x = (i: number) => 10 + (i * (w - 20)) / Math.max(1, values.length - 1);
  const y = (v: number) => 18 + (1 - (v - lo) / (hi - lo)) * (h - 30);
  const lv = (v: number) => Math.min(palette.length - 1, Math.max(0, Math.floor(((v - lo0) / Math.max(1e-9, hi0 - lo0)) * palette.length)));
  return (
    <View accessible accessibilityLabel={label}>
      <View style={{ height: h }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
        {w > 0 ? (
          <Svg width={w} height={h}>
            {[0.25, 0.5, 0.75].map((f) => (
              <Line key={f} x1={0} x2={w} y1={18 + f * (h - 30)} y2={18 + f * (h - 30)} stroke={C.line} strokeWidth={1} />
            ))}
            {values.slice(1).map((v, i) => {
              const c = palette[lv((v + values[i]) / 2)];
              return (
                <React.Fragment key={i}>
                  {fill ? <Path d={`M${x(i)},${y(values[i])} L${x(i + 1)},${y(v)} L${x(i + 1)},${h} L${x(i)},${h} Z`} fill={c} opacity={0.18} /> : null}
                  <Line x1={x(i)} y1={y(values[i])} x2={x(i + 1)} y2={y(v)} stroke={c} strokeWidth={3} strokeLinecap="round" />
                </React.Fragment>
              );
            })}
            {avg != null ? (
              <>
                <Line x1={0} x2={w} y1={y(avg)} y2={y(avg)} stroke="#6B7482" strokeWidth={1} strokeDasharray="4 4" />
                <SvgText x={w - 2} y={y(avg) - 4} fontSize={10} fill="#6B7482" textAnchor="end">
                  avg
                </SvgText>
              </>
            ) : null}
            {best != null && values[best] != null ? (
              <>
                <Circle cx={x(best)} cy={y(values[best])} r={5.5} fill={palette[lv(values[best])]} stroke={C.card} strokeWidth={2} />
                {bestLabel ? (
                  <SvgText x={Math.min(w - 20, Math.max(20, x(best)))} y={y(values[best]) - 10} fontSize={11} fontWeight="800" fill={palette[lv(values[best])]} textAnchor="middle">
                    {bestLabel(best)}
                  </SvgText>
                ) : null}
              </>
            ) : null}
          </Svg>
        ) : null}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginHorizontal: 4 }}>
        {xLabels.map((l, i) => (
          <Text key={i} style={{ color: C.sub, fontSize: 11.5 }}>
            {l}
          </Text>
        ))}
      </View>
    </View>
  );
}

/** Apple Weather's mark and "Data sources": always the last line on a screen with weather. */
export function WeatherCredit({ weather }: { weather?: Pick<RideWeather, 'attributionLogo' | 'attributionUrl'> | null }) {
  const url = weather?.attributionUrl ?? 'https://weatherkit.apple.com/legal-attribution.html';
  return (
    <Pressable onPress={() => Linking.openURL(url)} accessibilityRole="link" accessibilityLabel="Apple Weather data sources" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 4 }}>
      {weather?.attributionLogo ? (
        <Image source={{ uri: weather.attributionLogo }} style={{ width: 80, height: 14 }} resizeMode="contain" />
      ) : (
        <Text style={{ color: C.faint, fontSize: 11.5, fontWeight: '700' }}>
          <Ionicons name="logo-apple" size={12} color={C.faint} /> Weather
        </Text>
      )}
      <Text style={{ color: C.sub, fontSize: 11, textDecorationLine: 'underline' }}>Data sources</Text>
    </Pressable>
  );
}
