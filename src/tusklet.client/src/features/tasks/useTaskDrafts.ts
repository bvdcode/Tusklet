import {
  skipToken,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";

export const taskDraftsKey = ["task-drafts"];

type DraftField = "title" | "note" | "add" | `step:${string}`;
type TaskDraft = Partial<Record<DraftField, string>>;
type TaskDrafts = Record<string, TaskDraft>;

function writeTaskDraft(
  client: QueryClient,
  draftId: string,
  draft: TaskDraft,
) {
  client.setQueryData<TaskDrafts>(taskDraftsKey, (previous) => {
    if (Object.keys(draft).length) {
      return { ...previous, [draftId]: draft };
    }
    if (previous && draftId in previous) {
      const remaining = { ...previous };
      delete remaining[draftId];
      return remaining;
    }
    return previous;
  });
}

export function discardTaskDrafts(client: QueryClient, draftId: string) {
  writeTaskDraft(client, draftId, {});
}

export default function useTaskDrafts(draftId: string) {
  const client = useQueryClient();
  const { data: drafts } = useQuery({
    queryKey: taskDraftsKey,
    queryFn: skipToken,
    select: (items: TaskDrafts) => items[draftId],
    gcTime: Infinity,
  });

  function read() {
    return client.getQueryData<TaskDrafts>(taskDraftsKey)?.[draftId];
  }

  function discard(field: DraftField, submitted?: string) {
    const stored = read();
    if (
      stored?.[field] === undefined ||
      (submitted !== undefined && stored[field] !== submitted)
    ) {
      return false;
    }
    const remaining = { ...stored };
    delete remaining[field];
    writeTaskDraft(client, draftId, remaining);
    return true;
  }

  function remember(field: DraftField, value: string) {
    writeTaskDraft(client, draftId, { ...read(), [field]: value });
    return () => discard(field, value);
  }

  return { drafts, discard, remember };
}
