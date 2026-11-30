import { useNavigate, useSearchParams } from "react-router-dom";
import { isTaskDueFilter, tasksPath } from "./taskRoutes";

export default function useTaskFilters(timeZone: string) {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const archived = params.get("archived") === "true";
  const requested = params.get("due");
  const filter = !archived && isTaskDueFilter(requested) ? requested : null;

  function setArchived(value: boolean) {
    const next = new URLSearchParams(params);
    if (value) {
      next.set("archived", "true");
      next.delete("due");
    } else {
      next.delete("archived");
    }
    void navigate({ pathname: tasksPath, search: next.toString() });
  }

  return {
    listId: params.get("list") ?? "",
    setListId: (listId: string) => {
      const next = new URLSearchParams(params);
      if (listId) {
        next.set("list", listId);
      } else {
        next.delete("list");
      }
      void navigate(
        { pathname: tasksPath, search: next.toString() },
        { replace: true },
      );
    },
    archived,
    filter,
    setArchived,
    emptyLabel: archived
      ? ("tasks.emptyArchive" as const)
      : ("tasks.empty" as const),
    today: new Intl.DateTimeFormat("sv-SE", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      timeZone,
    }).format(new Date()),
    clearDueFilter: () => {
      setParams(
        (previous) => {
          const next = new URLSearchParams(previous);
          next.delete("due");
          return next;
        },
        { replace: true },
      );
    },
  };
}
