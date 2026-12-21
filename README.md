# Lift

A simple workout log for iPhone, part of the same suite as Commute (same dark look, same shared music).

- **Workout:** start a routine (Push / Pull / Legs) or an empty workout. Each set is pre-filled with last time's numbers, so a normal set is one tap on ✓. Ticking a set starts the rest timer, and a notification comes when rest is up, even with the phone locked.
- **History:** every workout by month, with your notes.
- **Progress:** a chart for each exercise (estimated 1RM or volume) and your best set.
- **Setup (gear):** rest timer, routines, exercises with cues, music.

## Build notes

- Expo SDK 58, TypeScript. Full builds go through EAS Build → TestFlight; JS-only changes through `eas update`.
- Native parts (they need a full build when changed): `expo-notifications`, `expo-haptics`, `react-native-svg`, `react-native-view-shot`, `expo-sharing`, and the local module `modules/suite-music`.
- `modules/suite-music` is the music player shared with Commute. Its no-repeat shuffle lives in the App Group `group.com.brianmangaru.music`. Keep this folder identical in both apps.
- Logic tests: `npm test` (plain functions in `src/logic.ts`, no React Native).
