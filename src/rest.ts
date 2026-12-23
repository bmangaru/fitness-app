import * as Notifications from 'expo-notifications';
import { endLiveRest, LiveInfo, startLiveRest, updateLiveRest } from '../modules/lift-rest';

// The rest timer's "time's up" alert. It's scheduled on the phone when you tick a set, so it
// comes even with the screen locked or another app open, and is replaced by the next one.

const REST_ID = 'rest-timer';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: false,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

let asked = false;

/** Asks once for notifications. Returns whether they're allowed. */
export async function allowNotifications() {
  try {
    const now = await Notifications.getPermissionsAsync();
    if (now.granted || asked) return now.granted;
    asked = true;
    const r = await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true, allowBadge: false } });
    return r.granted;
  } catch {
    return false;
  }
}

async function scheduleRestEnd(seconds: number, body: string) {
  await cancelRestEnd();
  if (seconds < 1) return;
  try {
    if (!(await allowNotifications())) return;
    await Notifications.scheduleNotificationAsync({
      identifier: REST_ID,
      // Lift's own ding-ding (assets/sounds/rest-bell.wav, bundled by the build).
      content: { title: 'Rest over', body, sound: 'rest-bell.wav' },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: Math.round(seconds), repeats: false },
    });
  } catch {
    // Not allowed or not available (Expo Go): the bar in the app still counts down.
  }
}

async function cancelRestEnd() {
  try {
    await Notifications.cancelScheduledNotificationAsync(REST_ID);
  } catch {
    // Nothing scheduled.
  }
}

// ---------------- One rest, three places: the app, the alert, the Lock Screen card ----------------

/** The Lock Screen card's text, plus the "Rest over" alert's body. */
export type RestInfo = LiveInfo & { body: string };

let lastBody = 'Time for your next set';

/** Starts a rest: schedules "Rest over" and shows the Lock Screen countdown. */
// The alert is scheduled first, then the card. With the push server on, the card's push is the
// alert (it wakes the screen with the same sound), so once the server confirms, the native side
// takes this local one back: one alert, not two. Without signal it stays, so you're never missed.
export async function beginRest(endsAt: number, totalSec: number, info: RestInfo): Promise<string> {
  lastBody = info.body;
  await scheduleRestEnd((endsAt - Date.now()) / 1000, info.body);
  const { body, ...live } = info;
  return startLiveRest(live, body, endsAt, totalSec);
}

/** The rest got longer or shorter (‹ › in the app). */
export async function moveRest(endsAt: number, totalSec: number) {
  await scheduleRestEnd((endsAt - Date.now()) / 1000, lastBody);
  updateLiveRest(endsAt, totalSec);
}

/** Rest skipped, over, or the workout ended: no alert, no card. */
export function endRest() {
  cancelRestEnd();
  endLiveRest();
}
