import * as Notifications from 'expo-notifications';
import type { Data } from './types';

// Lift used to schedule a streak saver, monthly medal alerts and a workout reminder.
// Those are gone: the rest timer is the only alert now. This clears any that an older
// version left scheduled on the phone, so none of them ever fire.

const PREFIX = 'lift-';
let cleared = false;

export async function scheduleAlerts(_data?: Data) {
  if (cleared) return;
  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(scheduled.filter((n) => n.identifier.startsWith(PREFIX)).map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
    cleared = true;
  } catch {
    // Not available (Expo Go): nothing to clear.
  }
}
