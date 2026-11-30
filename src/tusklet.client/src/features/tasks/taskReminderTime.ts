import dayjs from "dayjs";
import timezone from "dayjs/plugin/timezone";
import utc from "dayjs/plugin/utc";

dayjs.extend(utc);
dayjs.extend(timezone);

const morning = "09:00";
export const reminderInputFormat = "YYYY-MM-DDTHH:mm";

export function suggestedReminder(
  dueDate: string | null,
  reminderAt: string | null,
  timeZone: string,
) {
  const now = dayjs().tz(timeZone);
  if (reminderAt && dayjs(reminderAt).isAfter(now)) {
    return dayjs(reminderAt).tz(timeZone);
  }
  if (dueDate) {
    const dueMorning = dayjs.tz(`${dueDate}T${morning}`, timeZone);
    if (dueMorning.isAfter(now)) {
      return dueMorning;
    }
  }
  const today = dayjs.tz(`${now.format("YYYY-MM-DD")}T${morning}`, timeZone);
  if (today.isAfter(now)) {
    return today;
  }
  return dayjs.tz(
    `${now.add(1, "day").format("YYYY-MM-DD")}T${morning}`,
    timeZone,
  );
}

export function parseReminder(value: string, timeZone: string) {
  if (!value || !dayjs(value).isValid()) {
    return null;
  }
  const time = dayjs.tz(value, timeZone);
  return time.format(reminderInputFormat) === value && time.isAfter(dayjs())
    ? time
    : null;
}
