import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useRef } from 'react';
import { Text, View } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
import type { RideWeather } from '../../modules/lift-ride';
import { C } from '../theme';

/** Route colours, 0 → 4. Speed: orange (slower) to green (faster). Height: blue (lower) to orange (higher). */
export const SPEED_COLORS = ['#FF8A5B', '#FFB86B', '#F2C14E', '#A3E635', '#4ADE80'];
export const HEIGHT_COLORS = ['#5AA9FF', '#38BDF8', '#4ADE80', '#F2C14E', '#FFB86B'];

type LatLng = { latitude: number; longitude: number };

/**
 * A dark Apple map. Draws the route in one colour, or coloured step by step (levels 0–4), with a
 * green start dot, and an optional finish square. Apple draws its own "Maps · Legal" label at the
 * bottom left. The weather pill sits at the top left, like Commute's.
 */
export default function RouteMap({
  coords,
  levels,
  palette = SPEED_COLORS,
  color = C.blue,
  height,
  live = false,
  finished = false,
  center,
  weather,
}: {
  coords: LatLng[];
  levels?: number[];
  palette?: string[];
  color?: string;
  height: number;
  live?: boolean;
  finished?: boolean;
  center?: LatLng | null;
  weather?: RideWeather | null;
}) {
  const map = useRef<MapView>(null);

  // Runs of the same colour become one line each, so a long ride stays light to draw.
  const runs = useMemo(() => {
    if (!levels || coords.length < 2) return [];
    const out: { color: string; points: LatLng[] }[] = [];
    for (let i = 1; i < coords.length; i++) {
      const c = palette[levels[i - 1] ?? 2];
      const last = out[out.length - 1];
      if (last && last.color === c) last.points.push(coords[i]);
      else out.push({ color: c, points: [coords[i - 1], coords[i]] });
    }
    return out;
  }, [coords, levels, palette]);

  // Fit the whole route once it's there; while riding, follow the newest point.
  useEffect(() => {
    if (!map.current) return;
    if (live) {
      const here = coords[coords.length - 1] ?? center;
      if (here) map.current.animateCamera({ center: here, zoom: 15 }, { duration: 600 });
    } else if (coords.length > 1) {
      map.current.fitToCoordinates(coords, { edgePadding: { top: 40, right: 30, bottom: 40, left: 30 }, animated: false });
    } else if (center) {
      map.current.animateCamera({ center, zoom: 14 }, { duration: 0 });
    }
  }, [coords.length, live, center?.latitude, center?.longitude]);

  return (
    <View style={{ height, borderRadius: 16, overflow: 'hidden', backgroundColor: '#151A21' }}>
      <MapView
        ref={map}
        style={{ flex: 1 }}
        userInterfaceStyle="dark"
        showsUserLocation={live || (!coords.length && !finished)}
        showsCompass={false}
        showsPointsOfInterests={false}
        pitchEnabled={false}
        rotateEnabled={false}
        initialRegion={center ? { ...center, latitudeDelta: 0.02, longitudeDelta: 0.02 } : undefined}
      >
        {levels
          ? runs.map((r, i) => <Polyline key={i} coordinates={r.points} strokeColor={r.color} strokeWidth={5} lineCap="round" lineJoin="round" />)
          : coords.length > 1
            ? [<Polyline key="route" coordinates={coords} strokeColor={color} strokeWidth={5} lineCap="round" lineJoin="round" />]
            : null}
        {coords.length ? (
          <Marker coordinate={coords[0]} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
            <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: C.green, borderWidth: 2, borderColor: C.bg }} />
          </Marker>
        ) : null}
        {finished && coords.length > 1 ? (
          <Marker coordinate={coords[coords.length - 1]} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
            <View style={{ width: 13, height: 13, borderRadius: 3, backgroundColor: C.text, borderWidth: 2, borderColor: C.bg }} />
          </Marker>
        ) : null}
      </MapView>
      {weather ? (
        <View
          pointerEvents="none"
          accessible
          accessibilityLabel={`Weather: ${Math.round(weather.tempF)} degrees, ${weather.condition}, wind ${Math.round(weather.windMph)} miles an hour`}
          style={{ position: 'absolute', left: 10, top: 10, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 11, paddingVertical: 6, borderRadius: 999, backgroundColor: 'rgba(14,17,22,0.85)', borderWidth: 1, borderColor: C.line }}
        >
          <Ionicons name="partly-sunny-outline" size={16} color="#7FD3FF" />
          <Text style={{ color: C.text, fontSize: 15, fontWeight: '800' }}>{Math.round(weather.tempF)}°</Text>
          <Text style={{ color: C.faint, fontSize: 12 }}>
            {weather.condition} · {Math.round(weather.windMph)} mph wind
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/** "Slower ▬▬▬ Faster" under a coloured map. */
export function ColorScale({ left, right, palette }: { left: string; right: string; palette: string[] }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Text style={{ color: C.sub, fontSize: 11.5 }}>{left}</Text>
      <View style={{ flex: 1, height: 6, borderRadius: 3, flexDirection: 'row', overflow: 'hidden' }}>
        {palette.map((c) => (
          <View key={c} style={{ flex: 1, backgroundColor: c }} />
        ))}
      </View>
      <Text style={{ color: C.sub, fontSize: 11.5 }}>{right}</Text>
    </View>
  );
}
