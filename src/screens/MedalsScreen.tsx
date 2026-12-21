import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Nav } from '../../App';
import Medal from '../components/Medal';
import MedalPopup, { replayItem } from '../components/MedalPopup';
import { MedalRow } from '../components/Progression';
import { Card, SectionLabel, TopBar } from '../components/ui';
import { allMedalProgress, Earned, MEDALS, medalProgress, medalStats, monthKeyOf, monthProgress, tierBarColor, tierCounts, TIER_LABEL, TIERS, yearMedals } from '../progress';
import { useData } from '../store';
import { C } from '../theme';

const MONTH_ABBR = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Every medal: this month's, the five that grow all year, and a year of monthly medals. */
export default function MedalsScreen({ nav }: { nav: Nav }) {
  const { data } = useData();
  const [replay, setReplay] = useState<Earned[] | null>(null);
  const now = Date.now();
  const year = new Date(now).getFullYear();

  const medals = useMemo(() => {
    const stats = medalStats(data.workouts, data.settings, now);
    return MEDALS.map((m) => medalProgress(m, stats[m.id]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.workouts, data.settings]);
  const month = monthProgress(data.workouts, monthKeyOf(now));
  const months = yearMedals(data.workouts, year, now);
  const counts = tierCounts(allMedalProgress(data.workouts, data.settings, now));

  const show = (p: typeof month) => {
    const item = replayItem(p);
    if (item) setReplay([item]);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <TopBar onBack={() => nav.back()} title="Medals" />
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 4, paddingBottom: 40, gap: 20 }}>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {TIERS.map((t) => (
            <View key={t} style={{ flex: 1, backgroundColor: C.card, borderRadius: 14, paddingVertical: 10, alignItems: 'center', gap: 2 }}>
              <Text style={{ color: tierBarColor(t), fontSize: 20, fontWeight: '800' }}>{counts[t]}</Text>
              <Text style={{ color: C.sub, fontSize: 11, fontWeight: '700', letterSpacing: 0.6 }}>{TIER_LABEL[t].toUpperCase()}</Text>
            </View>
          ))}
        </View>

        <View style={{ gap: 8 }}>
          <SectionLabel>This month</SectionLabel>
          <Pressable onPress={() => show(month)} disabled={!month.tier} accessibilityRole="button">
            <Card style={{ padding: 16, gap: 10 }}>
              <MedalRow p={month} size={60} />
              <Text style={{ color: C.sub, fontSize: 13 }}>{month.when}’s medal · 4, 8, 12 and 16 workouts. It starts fresh on the 1st.</Text>
            </Card>
          </Pressable>
        </View>

        <View style={{ gap: 8 }}>
          <SectionLabel>All-time</SectionLabel>
          <Card style={{ padding: 16, gap: 18 }}>
            {medals.map((p) => (
              <Pressable key={p.id} onPress={() => show(p)} disabled={!p.tier} accessibilityRole="button" style={{ gap: 6 }}>
                <MedalRow p={p} />
                <Text style={{ color: C.sub, fontSize: 12, lineHeight: 17, marginLeft: 66 }}>{p.desc}</Text>
              </Pressable>
            ))}
          </Card>
        </View>

        <View style={{ gap: 8 }}>
          <SectionLabel>{year}</SectionLabel>
          <Card style={{ padding: 14 }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 14 }}>
              {months.map((p, m) => (
                <Pressable key={m} onPress={() => p && show(p)} disabled={!p?.tier} style={{ width: '25%', alignItems: 'center', gap: 4 }} accessibilityRole="button" accessibilityLabel={`${MONTH_ABBR[m]}: ${p?.tier ? TIER_LABEL[p.tier] : 'no medal'}`}>
                  {p ? <Medal medal={p} tier={p.tier} size={46} /> : <View style={{ width: 46, height: 46, borderRadius: 23, borderWidth: 2, borderColor: C.line, borderStyle: 'dotted' }} />}
                  <Text style={{ color: p?.tier ? C.text : C.sub, fontSize: 11, fontWeight: '600' }} numberOfLines={1}>
                    {p ? p.name : MONTH_ABBR[m]}
                  </Text>
                </Pressable>
              ))}
            </View>
          </Card>
        </View>

        <Text style={{ color: C.sub, fontSize: 12, textAlign: 'center' }}>Tap an earned medal to celebrate it again.</Text>
      </ScrollView>
      {replay ? <MedalPopup medals={replay} onClose={() => setReplay(null)} replay /> : null}
    </SafeAreaView>
  );
}
