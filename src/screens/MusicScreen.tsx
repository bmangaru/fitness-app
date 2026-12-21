import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Nav } from '../../App';
import { isMusicAvailable, musicAuthorize, musicPlaylists } from '../../modules/suite-music';
import NowPlaying from '../components/NowPlaying';
import { Card, Chip, TopBar, s as ui } from '../components/ui';
import { useMusic } from '../music';
import { useData } from '../store';
import { C } from '../theme';

export default function MusicScreen({ nav }: { nav: Nav }) {
  const { data, update } = useData();
  const settings = data.settings;
  const { state, error, play, control } = useMusic(true);
  const [access, setAccess] = useState<string | null>(null);
  const [lists, setLists] = useState<string[]>([]);

  // Ask for music access once, then list your playlists.
  useEffect(() => {
    if (!isMusicAvailable) return;
    musicAuthorize().then((a) => {
      setAccess(a);
      if (a === 'authorized') setLists(musicPlaylists());
    });
  }, []);

  const playlist = settings.playlistName;
  const found = lists.some((l) => l.toLowerCase() === playlist.toLowerCase());

  const reshuffle = () =>
    Alert.alert('Start a new shuffle?', `This reshuffles "${playlist}" and starts over, in Lift and Commute. Songs can repeat from your current round.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Reshuffle', onPress: () => play(playlist, true) },
    ]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <TopBar onBack={() => nav.back()} title="Music" backIcon="chevron-down" />
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 4, paddingBottom: 40, gap: 16 }}>

        {!isMusicAvailable ? (
          <Card style={{ padding: 20, gap: 8 }}>
            <Text style={{ color: C.text, fontSize: 17, fontWeight: '700' }}>Needs the new TestFlight build</Text>
            <Text style={{ color: C.sub, fontSize: 14, lineHeight: 20 }}>Install the latest Lift from TestFlight to play your music here.</Text>
          </Card>
        ) : access && access !== 'authorized' ? (
          <Card style={{ padding: 20, gap: 12 }}>
            <Text style={{ color: C.text, fontSize: 17, fontWeight: '700' }}>Music access is off</Text>
            <Text style={{ color: C.sub, fontSize: 14, lineHeight: 20 }}>
              Lift needs permission to play songs from your library. Turn on "Media & Apple Music" for Lift in Settings.
            </Text>
            <Pressable onPress={() => Linking.openSettings()} style={{ alignSelf: 'flex-start' }}>
              <Text style={{ color: C.blue, fontSize: 15, fontWeight: '700' }}>Open Settings ›</Text>
            </Pressable>
          </Card>
        ) : (
          <>
            <NowPlaying big state={state} playlist={playlist} onControl={control} onStart={() => play(playlist)} />

            {error ? (
              <View style={{ flexDirection: 'row', gap: 10, padding: 14, borderRadius: 14, backgroundColor: '#3A1D1D' }}>
                <Ionicons name="alert-circle" size={20} color="#FF8A80" />
                <Text style={{ color: '#FFD3CF', fontSize: 14, flex: 1 }}>{error}</Text>
              </View>
            ) : null}

            <Card>
              <Pressable onPress={() => play(playlist)} style={ui.row}>
                <Ionicons name="play-circle" size={24} color={C.purple} />
                <View style={{ flex: 1 }}>
                  <Text style={ui.rowText}>Play "{playlist}"</Text>
                  <Text style={ui.rowSub}>Picks up where you left off, no repeats</Text>
                </View>
              </Pressable>
              <View style={{ height: 1, backgroundColor: '#262C36', marginLeft: 16 }} />
              <Pressable onPress={reshuffle} style={ui.row}>
                <Ionicons name="shuffle" size={24} color={C.sub} />
                <View style={{ flex: 1 }}>
                  <Text style={ui.rowText}>Start a new shuffle</Text>
                  <Text style={ui.rowSub}>Reshuffle everything and start over</Text>
                </View>
              </Pressable>
            </Card>

            {lists.length ? (
              <View style={{ gap: 8 }}>
                <Text style={[ui.section, !found && { color: '#FF8A80' }]}>
                  {found ? 'Playlist' : `No "${playlist}" playlist found. Pick one:`}
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {lists.slice(0, 20).map((l) => (
                    <Chip key={l} label={l} selected={l.toLowerCase() === playlist.toLowerCase()} onPress={() => update((d) => ({ ...d, settings: { ...d.settings, playlistName: l } }))} />
                  ))}
                </View>
              </View>
            ) : null}

            <Text style={[ui.rowSub, { marginHorizontal: 4 }]}>
              Plays songs downloaded to this iPhone, and shows on the Lock Screen. Shares one no-repeat shuffle with Commute: a song heard in either app won't come up again until every song has played.
            </Text>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
