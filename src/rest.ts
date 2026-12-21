import * as Notifications from 'expo-notifications';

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

export async function scheduleRestEnd(seconds: number, exerciseName: string, nextSet: number) {
  await cancelRestEnd();
  if (seconds < 1) return;
  try {
    if (!(await allowNotifications())) return;
    await Notifications.scheduleNotificationAsync({
      identifier: REST_ID,
      content: { title: 'Rest over', body: `${exerciseName} · Set ${nextSet} is up`, sound: 'default' },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: Math.round(seconds), repeats: false },
    });
  } catch {
    // Not allowed or not available (Expo Go): the bar in the app still counts down.
  }
}

export async function cancelRestEnd() {
  try {
    await Notifications.cancelScheduledNotificationAsync(REST_ID);
  } catch {
    // Nothing scheduled.
  }
}
