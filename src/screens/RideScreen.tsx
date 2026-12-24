import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Nav } from '../../App';
import { isRideAvailable, ride, type RideState, type RideWeather } from '../../modules/lift-ride';
import { isMusicAvailable } from '../../modules/suite-music';
import { MiniPlayer } from '../components/NowPlaying';
import DeleteWorkoutSheet from '../components/DeleteWorkoutSheet';
import RideSummary, { WeatherCredit } from '../components/RideSummary';
import RouteMap from '../components/RouteMap';
import { Button, Card, TopBar } from '../components/ui';
import * as haptic from '../haptics';
import { clock, fmt, newId } from '../logic';
import { useMusic } from '../music';
import { M_PER_MI, outdoorPoints, paceClock, summarize, weightStale } from '../ride';
import { useData } from '../store';
import { C } from '../theme';
import type { Outdoor, OutdoorKind, Workout } from '../types';

type LatLng = { latitude: number; longitude: number };
type Phase = 'start' | 'live' | 'done';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const timeOf = (ms: number) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
const dayOf = (ms: number) => {
  const d = new Date(ms);
  return `${DAYS[d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()}`;
};

/**
 * A ride or walk: Start (Ride / Walk, the map with the weather, a rain heads-up), then live
 * (big distance, moving time, speed or pace, climb, auto-pause, Pause / Finish, music), then done
 * (the summary with Speed / Elevation, Save to History). Leaving mid-ride keeps it going: the
 * Lock Screen card keeps counting, and coming back picks it up.
 */
export default function RideScreen({ kind: startKind, nav }: { kind: OutdoorKind; nav: Nav }) {
  const { data, update } = useData();
  const [kind, setKind] = useState<OutdoorKind>(startKind);
  const [phase, setPhase] = useState<Phase>('start');
  const [here, setHere] = useState<LatLng | null>(null);
  const [denied, setDenied] = useState(false);
  const [weather, setWeather] = useState<RideWeather | null>(null);
  const [st, setSt] = useState<RideState | null>(null);
  const [coords, setCoords] = useState<LatLng[]>([]);
  const [done, setDone] = useState<{ o: Outdoor; startedAt: number } | null>(null);
  const weatherAt = useRef(0);
  const music = useMusic(isMusicAvailable);
  const playlist = data.settings.playlistName;
  const walk = kind === 'walk';
  const Sport = walk ? 'Walk' : 'Ride';

  // Already going (you left and came back)? Pick it up.
  useEffect(() => {
    const now = ride.state();
    if (now?.running) {
      setKind(now.kind);
      setSt(now);
      setCoords(ride.points(0).map((p) => ({ latitude: p[0], longitude: p[1] })));
      setPhase('live');
    }
  }, []);

  // Where you are, for the map and the weather.
  useEffect(() => {
    let off = false;
    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') return !off && setDenied(true);
        const last = await Location.getLastKnownPositionAsync({ maxAge: 120_000 });
        const pos = last ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
        if (off) return;
        const p = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
        setHere(p);
        weatherAt.current = Date.now();
        const w = await ride.weather(p.latitude, p.longitude);
        if (!off) setWeather(w);
      } catch {}
    })();
    return () => {
      off = true;
    };
  }, []);

  // While going: read the tracker every second, add new points, refresh the weather every 10 minutes.
  useEffect(() => {
    if (phase !== 'live') return;
    const t = setInterval(() => {
      const s = ride.state();
      if (!s) return;
      setSt(s);
      setCoords((cur) => {
        const more = ride.points(cur.length);
        return more.length ? [...cur, ...more.map((p) => ({ latitude: p[0], longitude: p[1] }))] : cur;
      });
      if (s.lat != null && s.lng != null && Date.now() - weatherAt.current > 10 * 60_000) {
        weatherAt.current = Date.now();
        ride.weather(s.lat, s.lng).then((w) => w && setWeather(w));
      }
    }, 1000);
    return () => clearInterval(t);
  }, [phase]);

  const start = async () => {
    if (!isRideAvailable) return Alert.alert('Needs the new build', 'Rides and walks work in Lift 1.6.0 from TestFlight.');
    if (denied || !here) {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setDenied(true);
        return;
      }
    }
    haptic.success();
    const card = await ride.start(kind);
    setCoords([]);
    setSt(ride.state());
    setPhase('live');
    if (card !== 'on' && card !== 'Live Activities are off for Lift') console.warn('Ride card:', card);
  };

  const finish = async () => {
    haptic.success();
    const r = await ride.finish();
    if (!r) return nav.back();
    const o = summarize(kind, r.points, r, data.settings.weightLb, weather ? { tempF: Math.round(weather.tempF), windMph: Math.round(weather.windMph), condition: weather.condition } : undefined);
    setDone({ o, startedAt: r.startedAt });
    setPhase('done');
  };

  const save = () => {
    if (!done) return;
    haptic.success();
    const w: Workout = {
      id: newId(),
      name: Sport,
      routineId: null,
      startedAt: done.startedAt,
      finishedAt: done.startedAt + done.o.totalSec * 1000,
      note: '',
      exercises: [],
      outdoor: done.o,
    };
    update((d) => ({ ...d, workouts: [w, ...d.workouts].sort((a, b) => b.startedAt - a.startedAt) }));
    nav.back();
    // Calories are only as good as the weight: ask once when it's 60 days old.
    if (weightStale(data.settings)) {
      setTimeout(
        () =>
          Alert.alert(`Still ${fmt(data.settings.weightLb ?? 0)} lb?`, 'Lift uses your weight for calories.', [
            { text: 'Update', onPress: () => askWeight(data.settings.weightLb, (lb) => update((d) => ({ ...d, settings: { ...d.settings, weightLb: lb, weightAt: Date.now() } }))) },
            { text: 'Yes', style: 'cancel', onPress: () => update((d) => ({ ...d, settings: { ...d.settings, weightAt: Date.now() } })) },
          ]),
        600,
      );
    }
  };

  const discard = () =>
    Alert.alert(`Discard this ${walk ? 'walk' : 'ride'}?`, 'It won’t be saved.', [
      { text: 'Keep', style: 'cancel' },
      {
        text: 'Discard',
        style: 'destructive',
        onPress: () => {
          ride.cancel();
          nav.back();
        },
      },
    ]);

  // ---------------- Done ----------------
  if (phase === 'done' && done) {
    const w = done.o.weather;
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top', 'bottom']}>
        <TopBar onBack={discard} backIcon="close" title={`${Sport} done`} />
        <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 0, gap: 14 }}>
          <Text style={{ color: C.sub, fontSize: 13, textAlign: 'center' }}>
            {dayOf(done.startedAt)} · {timeOf(done.startedAt)}
            {w ? ` · ${w.tempF}° · ${w.windMph} mph wind` : ''}
          </Text>
          <RideSummary o={done.o} startedAt={done.startedAt} />
          <Button label="Save to History" onPress={save} />
          {w ? <WeatherCredit weather={weather} /> : null}
        </ScrollView>
      </SafeAreaView>
    );
  }

  // ---------------- Live ----------------
  if (phase === 'live') {
    const s = st;
    const miles = (s?.distanceM ?? 0) / M_PER_MI;
    const mph = s && s.movingSec > 0 ? miles / (s.movingSec / 3600) : 0;
    const paused = !!s?.paused;
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top', 'bottom']}>
        <TopBar
          onBack={() => nav.back()}
          backIcon="chevron-down"
          title={paused ? `${Sport} · paused` : `${Sport} · ${clock(s?.totalSec ?? 0)}`}
          right={
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, height: 28, borderRadius: 14, backgroundColor: paused ? '#332B14' : C.greenDeep }}>
              {!paused ? <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: '#4ADE80' }} /> : null}
              <Text style={{ color: paused ? '#F2C14E' : '#4ADE80', fontSize: 12, fontWeight: '700' }}>{paused ? 'Paused' : 'GPS'}</Text>
            </View>
          }
        />
        <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 0, gap: 14 }}>
          <RouteMap coords={coords} height={250} live center={here} weather={weather} />
          {paused ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 10, borderRadius: 14, backgroundColor: '#332B14', borderWidth: 1, borderColor: '#5A4A1C' }}>
              <Ionicons name="pause" size={16} color="#F2C14E" />
              <Text style={{ color: '#FBE7A8', fontSize: 15, fontWeight: '700' }}>{s?.autoPaused ? 'Auto-paused · starts again when you move' : 'Paused'}</Text>
            </View>
          ) : null}
          <View style={{ alignItems: 'center' }} accessible accessibilityLabel={`${fmt(miles)} miles`}>
            <Text style={{ color: C.text, fontSize: 64, fontWeight: '800', lineHeight: 70 }}>
              {miles.toFixed(miles < 10 ? 2 : 1)}
              <Text style={{ color: C.sub, fontSize: 22 }}> mi</Text>
            </Text>
            <Text style={{ color: C.sub, fontSize: 12, fontWeight: '800', letterSpacing: 0.8 }}>DISTANCE</Text>
          </View>
          <Card style={{ padding: 14, flexDirection: 'row' }}>
            <LiveStat v={clock(s?.movingSec ?? 0)} l="Moving time" c={paused ? '#F2C14E' : C.text} />
            {walk ? <LiveStat v={miles >= 0.05 ? paceClock((s?.movingSec ?? 0) / miles) : '—'} u="/mi" l="Avg pace" c={C.blue} /> : <LiveStat v={fmt(mph)} u="mph" l="Avg speed" c={C.blue} />}
            <LiveStat v={fmt(Math.round((s?.climbM ?? 0) * 3.28084))} u="ft" l="Climb" />
          </Card>
          {walk && s?.steps ? (
            <Text style={{ color: C.sub, fontSize: 13, textAlign: 'center' }}>
              {s.steps.toLocaleString('en-US')} steps{s.cadence ? ` · ${Math.round(s.cadence)} steps/min` : ''}
            </Text>
          ) : null}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Pressable
              onPress={() => {
                haptic.tap();
                (s?.paused ? ride.resume() : ride.pause()).then(() => setSt(ride.state()));
              }}
              accessibilityRole="button"
              style={{ flex: 1, height: 56, borderRadius: 28, backgroundColor: C.line, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}
            >
              <Ionicons name={s?.paused ? 'play' : 'pause'} size={18} color={C.text} />
              <Text style={{ color: C.text, fontSize: 17, fontWeight: '700' }}>{s?.paused ? 'Resume' : 'Pause'}</Text>
            </Pressable>
            <Pressable onPress={finish} accessibilityRole="button" style={{ flex: 1, height: 56, borderRadius: 28, backgroundColor: C.green, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: C.bg, fontSize: 17, fontWeight: '800' }}>Finish</Text>
            </Pressable>
          </View>
          {isMusicAvailable ? <MiniPlayer state={music.state} playlist={playlist} onControl={music.control} onStart={() => music.play(playlist)} onOpen={() => nav.open({ name: 'music' })} /> : null}
          {weather ? <WeatherCredit weather={weather} /> : null}
        </ScrollView>
      </SafeAreaView>
    );
  }

  // ---------------- Start ----------------
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top', 'bottom']}>
      <TopBar onBack={() => nav.back()} title="Outdoor" />
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 0, gap: 14 }}>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {(['ride', 'walk'] as OutdoorKind[]).map((k) => {
            const on = kind === k;
            return (
              <Pressable
                key={k}
                onPress={() => {
                  haptic.tap();
                  setKind(k);
                }}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                style={{ flex: 1, alignItems: 'center', gap: 6, paddingVertical: 14, borderRadius: 16, backgroundColor: on ? C.blueDeep : C.card, borderWidth: 2, borderColor: on ? C.blue : 'transparent' }}
              >
                <Ionicons name={k === 'walk' ? 'walk' : 'bicycle'} size={28} color={on ? C.blue : C.sub} />
                <Text style={{ color: on ? C.text : C.sub, fontSize: 16, fontWeight: '700' }}>{k === 'walk' ? 'Walk' : 'Ride'}</Text>
              </Pressable>
            );
          })}
        </View>
        <RouteMap coords={[]} height={280} center={here} weather={weather} />
        {denied ? (
          <Pressable onPress={() => Linking.openSettings()} style={{ flexDirection: 'row', gap: 10, padding: 12, borderRadius: 14, backgroundColor: C.redDeep }}>
            <Ionicons name="location-outline" size={20} color={C.red} />
            <Text style={{ flex: 1, color: '#FFD2CE', fontSize: 14, lineHeight: 19 }}>Lift needs your location to track rides and walks. Tap to open Settings and allow it “While Using the App”.</Text>
          </Pressable>
        ) : null}
        {weather?.rainAt ? <RainNote at={weather.rainAt} /> : null}
        <LastAndWeek kind={kind} />
        <Button label={`Start ${walk ? 'walk' : 'ride'}`} onPress={start} />
        {weather ? <WeatherCredit weather={weather} /> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function LiveStat({ v, u, l, c = C.text }: { v: string; u?: string; l: string; c?: string }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={{ color: c, fontSize: 24, fontWeight: '800' }} numberOfLines={1} adjustsFontSizeToFit>
        {v}
        {u ? <Text style={{ color: C.sub, fontSize: 13, fontWeight: '600' }}> {u}</Text> : null}
      </Text>
      <Text style={{ color: C.sub, fontSize: 11, fontWeight: '800', letterSpacing: 0.6 }}>{l.toUpperCase()}</Text>
    </View>
  );
}

/** "Rain around 7:20" before you head out. */
function RainNote({ at }: { at: number }) {
  const mins = Math.max(0, Math.round((at - Date.now()) / 60000));
  return (
    <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', padding: 12, borderRadius: 14, backgroundColor: C.orangeDeep }}>
      <Ionicons name="rainy-outline" size={22} color={C.orange} />
      <Text style={{ flex: 1, color: '#FFE2BF', fontSize: 14, lineHeight: 19 }}>
        <Text style={{ fontWeight: '800' }}>{mins < 10 ? 'Rain starting soon.' : `Rain around ${timeOf(at)}.`}</Text>
        {mins >= 10 ? ` That's about ${mins >= 90 ? `${Math.round(mins / 60)} hours` : `${mins} min`} from now.` : ' Maybe a short one today.'}
      </Text>
    </View>
  );
}

/** Last ride and this week's total, under the map. */
function LastAndWeek({ kind }: { kind: OutdoorKind }) {
  const { data } = useData();
  const { last, week, count } = useMemo(() => {
    const pts = outdoorPoints(data.workouts, kind);
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - start.getDay());
    const inWeek = pts.filter((p) => p.at >= start.getTime());
    return { last: pts[pts.length - 1], week: inWeek.reduce((n, p) => n + p.o.miles, 0), count: inWeek.length };
  }, [data.workouts, kind]);
  if (!last) return null;
  const noun = kind === 'walk' ? 'walk' : 'ride';
  return (
    <Card style={{ padding: 14, flexDirection: 'row', gap: 10 }}>
      <View style={{ flex: 1 }}>
        <Text style={{ color: C.sub, fontSize: 11, fontWeight: '800', letterSpacing: 0.6 }}>LAST {noun.toUpperCase()}</Text>
        <Text style={{ color: C.text, fontSize: 15, fontWeight: '700' }}>
          {fmt(last.o.miles)} mi · {clock(last.o.movingSec)}
        </Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: C.sub, fontSize: 11, fontWeight: '800', letterSpacing: 0.6 }}>THIS WEEK</Text>
        <Text style={{ color: C.text, fontSize: 15, fontWeight: '700' }}>
          {count} {noun}
          {count === 1 ? '' : 's'} · {fmt(week)} mi
        </Text>
      </View>
    </Card>
  );
}

/** "Your weight" (lb), asked with the number keyboard. */
export function askWeight(current: number | null, onSet: (lb: number) => void) {
  Alert.prompt(
    'Your weight',
    'In pounds. Used only to estimate calories, and stays on your phone.',
    (t) => {
      const n = Number(String(t).replace(/[^0-9.]/g, ''));
      if (n >= 60 && n <= 600) onSet(Math.round(n * 10) / 10);
    },
    'plain-text',
    current ? String(current) : '',
    'decimal-pad',
  );
}

/** A saved ride or walk, opened from History: the same summary, plus Delete. */
export function OutdoorDetailScreen({ id, nav }: { id: string; nav: Nav }) {
  const { data, update } = useData();
  const [confirming, setConfirming] = useState<string | null>(null);
  const w = data.workouts.find((x) => x.id === id);
  if (!w?.outdoor) return null;
  const o = w.outdoor;
  const reallyDelete = () => {
    setConfirming(null);
    haptic.thud();
    nav.back();
    update((d) => ({ ...d, workouts: d.workouts.filter((x) => x.id !== id) }));
  };
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top', 'bottom']}>
      <TopBar onBack={() => nav.back()} title={w.name} />
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 0, gap: 14 }}>
        <Text style={{ color: C.sub, fontSize: 13, textAlign: 'center' }}>
          {dayOf(w.startedAt)} · {timeOf(w.startedAt)}
          {o.weather ? ` · ${o.weather.tempF}° · ${o.weather.windMph} mph wind` : ''}
        </Text>
        <RideSummary o={o} startedAt={w.startedAt} />
        <Pressable
          onPress={() => {
            haptic.tap();
            setConfirming(id);
          }}
          accessibilityRole="button"
          style={{ height: 50, borderRadius: 14, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text style={{ color: C.red, fontSize: 16, fontWeight: '600' }}>Delete</Text>
        </Pressable>
        {o.weather ? <WeatherCredit /> : null}
      </ScrollView>
      <DeleteWorkoutSheet id={confirming} onCancel={() => setConfirming(null)} onDelete={reallyDelete} />
    </SafeAreaView>
  );
}
