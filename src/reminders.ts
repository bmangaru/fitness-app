import * as Notifications from 'expo-notifications';
import { monthKeyOf, monthProgress, TIER_LABEL, weekRing, weekStreak, monthNameFor, dayKey } from './progress';
import type { Data } from './types';

// Every alert apart from the rest timer: the streak saver, the monthly medal and your own
// workout reminder. All scheduled on the phone, and planned again whenever you finish a
// workout, open the app or change a setting, so their numbers stay true. Nothing automatic
// comes between 9:30 PM and 7 AM.

const PREFIX = 'lift-';
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

type Plan = { id: string; at: Date; title: string; body: string };

/** What to schedule, worked out from your data. Plain logic, so it can be reasoned about on its own. */
export function planAlerts(data: Data, now = Date.now()): Plan[] {
  const out: Plan[] = [];
  const s = data.settings;
  const today = new Date(now);
  const at = (d: Date, h: number, m = 0) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m);
  const sunday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - today.getDay());

  // Streak saver: on a streak, and this week's goal isn't met yet.
  if (s.streakSaver) {
    const ring = weekRing(data.workouts, s, now);
    const streak = weekStreak(data.workouts, s, now);
    if (streak.current > 0 && !ring.closed) {
      const friday = at(new Date(sunday.getFullYear(), sunday.getMonth(), sunday.getDate() + 5), 17);
      const saturday = at(new Date(sunday.getFullYear(), sunday.getMonth(), sunday.getDate() + 6), 10);
      const when = friday.getTime() > now ? friday : saturday.getTime() > now ? saturday : null;
      if (when) {
        const left = ring.left;
        const days = when === friday ? '2 days left' : 'last day';
        out.push({
          id: `${PREFIX}streak`,
          at: when,
          title: `Keep your ${streak.current}-week streak`,
          body: `${left} workout${left === 1 ? '' : 's'} left this week · ${days}`,
        });
      }
    }
  }

  // Monthly medal: 3 days before the month ends, and on the 1st.
  if (s.monthlyAlerts) {
    const mk = monthKeyOf(now);
    const p = monthProgress(data.workouts, mk);
    const lastDay = new Date(today.getFullYear(), today.getMonth() + 1, 0);
    const nearEnd = at(new Date(lastDay.getFullYear(), lastDay.getMonth(), lastDay.getDate() - 3), 18);
    if (!p.maxed && nearEnd.getTime() > now) {
      out.push({
        id: `${PREFIX}month-end`,
        at: nearEnd,
        title: `3 days left for ${p.name}`,
        body: `${p.toGo} more workout${p.toGo === 1 ? '' : 's'} for ${p.nextTier ? TIER_LABEL[p.nextTier] : 'the next tier'} this month.`,
      });
    }
    const first = at(new Date(today.getFullYear(), today.getMonth() + 1, 1), 9);
    const nextName = monthNameFor(first.getFullYear(), first.getMonth());
    out.push({
      id: `${PREFIX}month-start`,
      at: first,
      title: `New month: ${nextName}`,
      body: `${MONTHS[today.getMonth()]}: ${p.tier ? `${TIER_LABEL[p.tier]}, ${p.value} workouts` : `${p.value} workout${p.value === 1 ? '' : 's'}`}. A fresh medal starts today.`,
    });
  }

  // Your workout reminder: the next 7 days you picked, skipped once you've worked out that day.
  if (s.reminder.on && s.reminder.days.length) {
    const doneDays = new Set(data.workouts.filter((w) => w.finishedAt != null).map((w) => dayKey(w.startedAt)));
    const ring = weekRing(data.workouts, s, now);
    for (let i = 0; i < 7; i++) {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i);
      if (!s.reminder.days.includes(d.getDay())) continue;
      const when = at(d, Math.floor(s.reminder.minute / 60), s.reminder.minute % 60);
      if (when.getTime() <= now || doneDays.has(dayKey(when.getTime()))) continue;
      const sameWeek = i < 7 - today.getDay();
      out.push({
        id: `${PREFIX}remind-${i}`,
        at: when,
        title: 'Time to lift',
        body: sameWeek ? `This week: ${ring.done} of ${ring.goal} workouts.` : 'A new week of workouts starts.',
      });
    }
  }
  return out;
}

let planning: Promise<void> | null = null;

/** Replaces Lift's scheduled alerts (not the rest timer) with a fresh plan. Asks for nothing. */
export async function scheduleAlerts(data: Data) {
  if (planning) await planning.catch(() => {});
  planning = (async () => {
    try {
      const perm = await Notifications.getPermissionsAsync();
      const scheduled = await Notifications.getAllScheduledNotificationsAsync();
      await Promise.all(scheduled.filter((n) => n.identifier.startsWith(PREFIX)).map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
      if (!perm.granted) return;
      for (const p of planAlerts(data)) {
        await Notifications.scheduleNotificationAsync({
          identifier: p.id,
          content: { title: p.title, body: p.body, sound: 'default' },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: p.at },
        });
      }
    } catch {
      // Not available (Expo Go) or not allowed: nothing to do.
    }
  })();
  return planning;
}
