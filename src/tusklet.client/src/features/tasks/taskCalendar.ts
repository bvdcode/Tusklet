import dayjs from "dayjs";
import timezone from "dayjs/plugin/timezone";
import utc from "dayjs/plugin/utc";
import { useCallback, useSyncExternalStore } from "react";

dayjs.extend(utc);
dayjs.extend(timezone);

export { dayjs };

export function getToday(timeZone: string) {
  return dayjs().tz(timeZone).format("YYYY-MM-DD");
}

export function useToday(timeZone: string) {
  const subscribe = useCallback(
    (notify: () => void) => {
      let timer: number;
      function schedule() {
        window.clearTimeout(timer);
        const tomorrow = dayjs()
          .tz(timeZone)
          .add(1, "day")
          .format("YYYY-MM-DD");
        const midnight = dayjs.tz(tomorrow, timeZone).valueOf();
        timer = window.setTimeout(schedule, midnight - Date.now());
        notify();
      }
      schedule();
      document.addEventListener("visibilitychange", schedule);
      window.addEventListener("focus", schedule);
      return () => {
        window.clearTimeout(timer);
        document.removeEventListener("visibilitychange", schedule);
        window.removeEventListener("focus", schedule);
      };
    },
    [timeZone],
  );
  return useSyncExternalStore(subscribe, () => getToday(timeZone));
}
