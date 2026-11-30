import { useSearchParams } from "react-router-dom";
import { isTaskDueFilter } from "./taskRoutes";

export default function useTaskDueFilter(timeZone: string) {
  const [params, setParams] = useSearchParams();
  const requested = params.get("due");
  return {
    filter: isTaskDueFilter(requested) ? requested : null,
    today: new Intl.DateTimeFormat("sv-SE", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      timeZone,
    }).format(new Date()),
    clear: () =>
      setParams(
        (previous) => {
          const next = new URLSearchParams(previous);
          next.delete("due");
          return next;
        },
        { replace: true },
      ),
  };
}
