import dayjs from "dayjs";
import timezone from "dayjs/plugin/timezone";
import utc from "dayjs/plugin/utc";

dayjs.extend(utc);
dayjs.extend(timezone);

export { dayjs };

export function getToday(timeZone: string) {
  return dayjs().tz(timeZone).format("YYYY-MM-DD");
}
