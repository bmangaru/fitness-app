import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { listEnter, listExit, listLayout } from '../motion';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Nav } from '../../App';
import { Card, Divider, PageHeader, SectionLabel, s as ui } from '../components/ui';
import { byMonth, duration, fmt, monthLabel, workoutStats } from '../logic';
import { allMedalProgress, allTime, closestMedal, dayKey, dayVolumes, dotSize, TIER_BAR, tierCounts, TIERS, TIER_LABEL, typicalDay } from '../progress';
import { useData } from '../store';
import { C } from '../theme';

const DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

export default function HistoryScreen({ bottomInset, nav }: { bottomInset: number; nav: Nav }) {
  const { data } = useData();
  const months = byMonth(data.workouts);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 8, paddingBottom: bottomInset + 24, gap: 16 }}>
        <PageHeader title="History" onSetup={() => nav.open({ name: 'setup' })} />

        <MonthCalendar nav={nav} />

        <AllTime nav={nav} />

        <Pressable onPress={() => nav.open({ name: 'addPast' })} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', marginLeft: 4 }}>
          <Ionicons name="add-circle-outline" size={20} color={C.blue} />
          <Text style={{ color: C.blue, fontSize: 15, fontWeight: '600' }}>Add a past workout</Text>
        </Pressable>

        {!months.length ? (
          <Card style={{ padding: 20, gap: 8 }}>
            <Ionicons name="calendar-outline" size={28} color={C.blue} />
            <Text style={{ color: C.text, fontSize: 17, fontWeight: '700' }}>No workouts yet</Text>
            <Text style={{ color: C.sub, fontSize: 14, lineHeight: 20 }}>Finished workouts show up here, newest first, with your notes.</Text>
          </Card>
        ) : null}

        {months.map((m) => (
          <View key={m.title} style={{ gap: 8 }}>
            <SectionLabel>
              {m.title} · {m.items.length} workout{m.items.length > 1 ? 's' : ''}
            </SectionLabel>
            <Card>
              {m.items.map((w, i) => {
                const st = workoutStats(w);
                const d = new Date(w.startedAt);
                return (
                  <Animated.View entering={listEnter} exiting={listExit} layout={listLayout} key={w.id}>
                    {i > 0 ? <Divider /> : null}
                    <Pressable accessibilityRole="button" onPress={() => nav.open({ name: 'workout', id: w.id })} style={[ui.row, { alignItems: 'flex-start', paddingVertical: 14 }]}>
                      <View style={{ width: 44, alignItems: 'center' }}>
                        <Text style={{ color: C.sub, fontSize: 11, fontWeight: '700' }}>{DAYS[d.getDay()]}</Text>
                        <Text style={{ color: C.text, fontSize: 22, fontWeight: '700' }}>{d.getDate()}</Text>
                      </View>
                      <View style={{ flex: 1, gap: 2 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Text style={[ui.rowText, { fontWeight: '700', flexShrink: 1 }]} numberOfLines={1}>
                            {w.name}
                          </Text>
                          {w.offDay ? <Ionicons name="moon" size={13} color={C.purple} accessibilityLabel="Off day" /> : null}
                          {w.outdoor ? <Ionicons name={w.outdoor.kind === 'walk' ? 'walk' : 'bicycle'} size={14} color="#4ADE80" accessibilityLabel={w.outdoor.kind === 'walk' ? 'Walk' : 'Ride'} /> : null}
                        </View>
                        <Text style={ui.rowSub}>
                          {w.outdoor
                            ? `${fmt(w.outdoor.miles)} mi · ${duration(w.outdoor.movingSec)} · ${w.outdoor.kind === 'walk' ? `${fmt(w.outdoor.avgMph)} mph` : `${fmt(w.outdoor.climbFt)} ft climb`}`
                            : `${duration(st.seconds)} · ${st.sets} sets · ${fmt(st.volume)} lb${w.manual ? ' · added' : ''}`}
                        </Text>
                        {w.note ? (
                          <Text style={[ui.rowSub, { color: C.faint, fontStyle: 'italic' }]} numberOfLines={1}>
                            "{w.note}"
                          </Text>
                        ) : null}
                      </View>
                      <Ionicons name="chevron-forward" size={18} color={C.sub} style={{ marginTop: 12 }} />
                    </Pressable>
                  </Animated.View>
                );
              })}
            </Card>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** All time (workouts, lifted, streak) and your medals, with the next one closest to earning. */
function AllTime({ nav }: { nav: Nav }) {
  const { data } = useData();
  const a = useMemo(() => allTime(data.workouts, data.settings), [data.workouts, data.settings]);
  const medals = useMemo(() => allMedalProgress(data.workouts, data.settings), [data.workouts, data.settings]);
  if (!a.workouts) return null;
  const tiers = tierCounts(medals);
  const next = closestMedal(medals);
  const since = a.since ? new Date(a.since) : null;
  return (
    <>
      <View style={{ gap: 8 }}>
        <SectionLabel>All time</SectionLabel>
        <Card style={{ padding: 14, gap: 10 }}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Big value={String(a.workouts)} label="WORKOUTS" />
            <Big value={`${fmt(a.lifted)} lb`} label="LIFTED" />
            <Big value={`${a.streak} wk`} label="STREAK" color={a.streak ? C.orange : C.text} />
          </View>
          {since ? <Text style={{ color: '#6B7482', fontSize: 12 }}>Since {MONTHS[since.getMonth()]} {since.getDate()}, {since.getFullYear()}</Text> : null}
        </Card>
      </View>
      <Pressable onPress={() => nav.open({ name: 'medals' })} accessibilityRole="button" accessibilityLabel="Medals. Open">
        <Card style={{ padding: 14, gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Ionicons name="ribbon" size={20} color={C.purple} />
            <Text style={{ flex: 1, color: C.text, fontSize: 16, fontWeight: '700' }}>Medals</Text>
            <Ionicons name="chevron-forward" size={18} color={C.sub} />
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {TIERS.map((t) => (
              <View key={t} style={{ flex: 1, alignItems: 'center', backgroundColor: '#20262F', borderRadius: 12, paddingVertical: 8 }}>
                <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: TIER_BAR[t], marginBottom: 4 }} />
                <Text style={{ color: tiers[t] ? C.text : '#6B7482', fontSize: 17, fontWeight: '800' }}>{tiers[t]}</Text>
                <Text style={{ color: '#6B7482', fontSize: 10, fontWeight: '800', letterSpacing: 0.5 }}>{TIER_LABEL[t].toUpperCase()}</Text>
              </View>
            ))}
          </View>
          {next ? (
            <Text style={{ color: C.sub, fontSize: 13 }}>
              Next: <Text style={{ color: C.text, fontWeight: '700' }}>{next.name} {next.tier.toLowerCase()}</Text> · {next.toGo}
            </Text>
          ) : null}
        </Card>
      </Pressable>
    </>
  );
}

function Big({ value, label, color = C.text }: { value: string; label: string; color?: string }) {
  return (
    <View style={{ flex: 1, backgroundColor: '#20262F', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 8 }}>
      <Text style={{ color: '#6B7482', fontSize: 10.5, fontWeight: '800', letterSpacing: 0.5 }}>{label}</Text>
      <Text style={{ color, fontSize: 18, fontWeight: '800' }} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
    </View>
  );
}

const WEEK = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/** A month of days: each workout day gets a dot sized by its volume against your typical day. */
function MonthCalendar({ nav }: { nav: Nav }) {
  const { data } = useData();
  const now = new Date();
  const [shift, setShift] = useState(0);
  const first = new Date(now.getFullYear(), now.getMonth() + shift, 1);
  const volumes = useMemo(() => dayVolumes(data.workouts), [data.workouts]);
  const todayKey = dayKey(now.getTime());
  const typical = typicalDay(volumes, todayKey);
  const daysIn = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const cells: (number | null)[] = [...Array(first.getDay()).fill(null), ...Array.from({ length: daysIn }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  const monthCount = data.workouts.filter((w) => w.finishedAt != null && new Date(w.startedAt).getMonth() === first.getMonth() && new Date(w.startedAt).getFullYear() === first.getFullYear()).length;

  const open = (key: string) => {
    const w = data.workouts.find((x) => dayKey(x.startedAt) === key);
    if (w) nav.open({ name: 'workout', id: w.id });
  };

  return (
    <Card style={{ padding: 14, gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Pressable onPress={() => setShift(shift - 1)} hitSlop={8} accessibilityLabel="Previous month" style={{ padding: 4 }}>
          <Ionicons name="chevron-back" size={20} color={C.text} />
        </Pressable>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text style={{ color: C.text, fontSize: 16, fontWeight: '700' }}>{monthLabel(first.getTime())}</Text>
          <Text style={{ color: C.sub, fontSize: 12 }}>
            {monthCount} workout{monthCount === 1 ? '' : 's'}
          </Text>
        </View>
        <Pressable onPress={() => setShift(Math.min(0, shift + 1))} disabled={shift === 0} hitSlop={8} accessibilityLabel="Next month" style={{ padding: 4 }}>
          <Ionicons name="chevron-forward" size={20} color={shift === 0 ? '#3A424E' : C.text} />
        </Pressable>
      </View>
      <View style={{ flexDirection: 'row' }}>
        {WEEK.map((d, i) => (
          <Text key={i} style={{ flex: 1, textAlign: 'center', color: C.sub, fontSize: 11, fontWeight: '700' }}>
            {d}
          </Text>
        ))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {cells.map((d, i) => {
          if (!d) return <View key={i} style={{ width: `${100 / 7}%`, height: 44 }} />;
          const key = dayKey(new Date(first.getFullYear(), first.getMonth(), d).getTime());
          const size = dotSize(volumes[key] ?? 0, typical);
          const isToday = key === todayKey;
          const future = key > todayKey;
          return (
            <Pressable key={i} onPress={() => open(key)} disabled={!size} style={{ width: `${100 / 7}%`, height: 44, alignItems: 'center', justifyContent: 'flex-start', paddingTop: 2 }} accessibilityLabel={`${d}${size ? ', workout' : ''}`}>
              <View style={[{ width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' }, isToday && { borderWidth: 1.5, borderColor: C.blue }]}>
                <Text style={{ color: future ? '#3A424E' : C.faint, fontSize: 12, fontWeight: isToday ? '800' : '500' }}>{d}</Text>
              </View>
              <View style={{ height: 18, justifyContent: 'center' }}>{size ? <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: C.blue }} /> : null}</View>
            </Pressable>
          );
        })}
      </View>
      <Text style={{ color: C.sub, fontSize: 12, textAlign: 'center' }}>Bigger dot, more weight lifted than your typical day.</Text>
    </Card>
  );
}
