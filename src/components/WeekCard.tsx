import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { tap } from '../haptics';
import { MUSCLES } from '../library';
import { fmt } from '../logic';
import { weekSummary, WEEK_SETS_RANGE } from '../progress';
import { useData } from '../store';
import { C, GROUPS } from '../theme';
import { Card } from './ui';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const SCALE = 20;
const SHORT: Partial<Record<string, string>> = { hamstrings: 'Hams' };

/**
 * "This week": workouts against your goal, sets and volume, then sets per group (Push, Pull, Legs,
 * Core) with their muscles underneath. Tap a group to see each muscle against the 10–20 range.
 */
export default function WeekCard() {
  const { data } = useData();
  const r = useMemo(() => weekSummary(data.workouts, data.exercises, data.settings), [data.workouts, data.exercises, data.settings]);
  const [open, setOpen] = useState<string | null>(null);
  if (!data.workouts.some((w) => w.finishedAt != null)) return null;
  const end = new Date(r.start + 6 * 86_400_000);
  const start = new Date(r.start);
  const range = start.getMonth() === end.getMonth() ? `${MONTHS[start.getMonth()]} ${start.getDate()} – ${end.getDate()}` : `${MONTHS[start.getMonth()]} ${start.getDate()} – ${MONTHS[end.getMonth()]} ${end.getDate()}`;

  return (
    <Card style={{ padding: 14, gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
        <Text style={{ color: C.text, fontSize: 17, fontWeight: '700' }}>This week</Text>
        <Text style={{ color: C.sub, fontSize: 12 }}>{range}</Text>
      </View>

      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Tile value={`${r.workouts} of ${r.goal}`} label="WORKOUTS" color={r.workouts >= r.goal ? '#4ADE80' : C.text} />
        <Tile value={String(r.sets)} label="SETS" />
        <Tile value={`${fmt(r.volume)} lb`} label="VOLUME" />
      </View>

      <View style={{ gap: 6 }}>
        {r.groups.map((g) => {
          const color = GROUPS[g.group].color;
          const on = open === g.group;
          const range10 = WEEK_SETS_RANGE.low * g.muscles.length;
          const max = SCALE * g.muscles.length;
          return (
            <Pressable
              key={g.group}
              onPress={() => {
                tap();
                setOpen(on ? null : g.group);
              }}
              accessibilityRole="button"
              accessibilityState={{ expanded: on }}
              accessibilityLabel={`${GROUPS[g.group].label}: ${g.sets} sets. ${on ? 'Hide' : 'Show'} muscles`}
              style={{ backgroundColor: '#20262F', borderRadius: 12, padding: 10, gap: 6 }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />
                <Text style={{ flex: 1, color: C.text, fontSize: 15, fontWeight: '700' }}>{GROUPS[g.group].label}</Text>
                <Text style={{ color: g.sets ? C.text : '#6B7482', fontSize: 14, fontWeight: '800' }}>
                  {g.sets} set{g.sets === 1 ? '' : 's'}
                </Text>
                <Ionicons name={on ? 'chevron-up' : 'chevron-down'} size={14} color={C.sub} />
              </View>
              <View style={{ height: 6, borderRadius: 3, backgroundColor: '#13171D', overflow: 'hidden' }}>
                <View style={{ position: 'absolute', left: `${(range10 / max) * 100}%`, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(74,222,128,0.12)' }} />
                {g.sets ? <View style={{ width: `${(Math.min(g.sets, max) / max) * 100}%`, height: 6, borderRadius: 3, backgroundColor: color }} /> : null}
              </View>
              {on ? (
                <View style={{ gap: 7, paddingTop: 4 }}>
                  {g.muscles.map((m) => (
                    <View key={m.muscle} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }} accessible accessibilityLabel={`${MUSCLES[m.muscle].label}: ${m.sets} sets`}>
                      <Text style={{ width: 78, color: C.faint, fontSize: 13 }}>{MUSCLES[m.muscle].label}</Text>
                      <View style={{ flex: 1, height: 10, borderRadius: 5, backgroundColor: '#13171D', overflow: 'hidden' }}>
                        <View style={{ position: 'absolute', left: `${(WEEK_SETS_RANGE.low / SCALE) * 100}%`, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(74,222,128,0.12)' }} />
                        {m.sets ? <View style={{ width: `${(Math.min(m.sets, SCALE) / SCALE) * 100}%`, height: 10, borderRadius: 5, backgroundColor: color }} /> : null}
                      </View>
                      <Text style={{ width: 22, textAlign: 'right', color: m.sets ? C.text : '#6B7482', fontSize: 13, fontWeight: '800' }}>{m.sets}</Text>
                    </View>
                  ))}
                  <Text style={{ color: '#6B7482', fontSize: 11.5 }}>Shaded: 10–20 sets a week per muscle.</Text>
                </View>
              ) : (
                <Text style={{ color: C.sub, fontSize: 12 }} numberOfLines={1}>
                  {g.muscles.map((m) => `${SHORT[m.muscle] ?? MUSCLES[m.muscle].label} ${m.sets}`).join(' · ')}
                </Text>
              )}
            </Pressable>
          );
        })}
      </View>

      {r.nudge ? (
        <View style={{ flexDirection: 'row', gap: 8, borderRadius: 10, padding: 10, backgroundColor: C.orangeDeep }}>
          <Ionicons name="alert-circle" size={17} color={C.orange} />
          <Text style={{ flex: 1, color: '#FFE2BF', fontSize: 13, lineHeight: 18 }}>{r.nudge}</Text>
        </View>
      ) : null}
      <Text style={{ color: '#6B7482', fontSize: 12 }}>Tap a group to see each muscle against the 10–20 sets range.</Text>
    </Card>
  );
}

function Tile({ value, label, color = C.text }: { value: string; label: string; color?: string }) {
  return (
    <View style={{ flex: 1, backgroundColor: '#20262F', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 8 }}>
      <Text style={{ color: '#6B7482', fontSize: 10.5, fontWeight: '800', letterSpacing: 0.5 }}>{label}</Text>
      <Text style={{ color, fontSize: 17, fontWeight: '800' }} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
    </View>
  );
}
