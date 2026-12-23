import "server-only";
import { dayIn, startOfDay } from "@/lib/analytics/stats";

/** The moment a local date and "HH:MM" happen in a time zone. */
export function zonedTime(day: string, time: string, timeZone: string): Date {
  const [hours, minutes] = time.split(":").map(Number);
  return new Date(startOfDay(day, timeZone).getTime() + ((hours || 0) * 60 + (minutes || 0)) * 60000);
}

const addDays = (day: string, days: number) => {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

export interface Schedule {
  campaign_type: string;
  target_date: string;
  target_time: string;
  frequency: string;
  repeat_days: number[];
  day_of_month: number;
  start_date: string;
  end_date: string;
  start_time: string;
}

/** When a campaign runs next after `after`, in the site's time zone; null when never again. */
export function nextRunAt(schedule: Schedule, after: Date, timeZone: string): Date | null {
  if (schedule.campaign_type === "scheduled") {
    const at = zonedTime(schedule.target_date, schedule.target_time, timeZone);
    return at > after ? at : null;
  }
  if (schedule.campaign_type !== "interval" || !schedule.start_date) return null;
  // Days are walked one by one from the start date (at most 13 months ahead).
  // A start date long past begins the walk at yesterday instead.
  const yesterday = addDays(dayIn(after, timeZone), -1);
  const first = schedule.start_date > yesterday ? schedule.start_date : yesterday;
  for (let offset = 0, day = first; offset < 400; offset++, day = addDays(day, 1)) {
    if (schedule.end_date && day > schedule.end_date) return null;
    const weekday = new Date(`${day}T12:00:00Z`).getUTCDay();
    const monthDay = Number(day.slice(8, 10));
    const lastDay = new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)), 0)).getUTCDate();
    const fits =
      schedule.frequency === "daily" ||
      (schedule.frequency === "weekly" && schedule.repeat_days.includes(weekday)) ||
      // The 31st in a 30-day month runs on its last day.
      (schedule.frequency === "monthly" && monthDay === Math.min(schedule.day_of_month, lastDay));
    if (!fits) continue;
    const at = zonedTime(day, schedule.start_time, timeZone);
    if (at > after) return at;
  }
  return null;
}
