import { useRef, useState, type ChangeEvent, type KeyboardEvent } from "react";
import type useTaskChecklist from "./useTaskChecklist";
import { skipToken, useQuery, useQueryClient } from "@tanstack/react-query";
import { withoutDraft, type TaskDrafts } from "./taskCache";
import { taskDraftsKey, type TaskStep } from "./tasksApi";

export function stepDraftsKey(draftId: string) {
  return [...taskDraftsKey, "steps", draftId];
}

export default function useStepDrafts(
  draftId: string,
  checklist: ReturnType<typeof useTaskChecklist>,
) {
  const [draft, setDraft] = useState<{ id: string; title: string } | null>(
    null,
  );
  const cancellingRef = useRef(false);
  const client = useQueryClient();
  const queryKey = stepDraftsKey(draftId);
  const { data: drafts } = useQuery<TaskDrafts>({
    queryKey,
    queryFn: skipToken,
    gcTime: Infinity,
  });

  function discard(key: string) {
    client.setQueryData(queryKey, withoutDraft(key));
  }

  function remember(key: string, title: string) {
    client.setQueryData<TaskDrafts>(queryKey, (current) => ({
      ...current,
      [key]: title,
    }));
    return () => {
      if (client.getQueryData<TaskDrafts>(queryKey)?.[key] === title) {
        discard(key);
      }
    };
  }

  function saveStepTitle(step: TaskStep) {
    if (cancellingRef.current || checklist.stepPending(step.id).renaming) {
      return;
    }
    const next = (
      draft?.id === step.id ? draft.title : drafts?.[step.id]
    )?.trim();
    setDraft(null);
    if (!next || next === step.title) {
      discard(step.id);
      return;
    }
    checklist.mutate(
      { type: "rename", stepId: step.id, title: next },
      remember(step.id, next),
    );
  }

  function handleStepKeyDown(event: KeyboardEvent, id: string) {
    const { key, nativeEvent, target } = event;
    if (nativeEvent.isComposing || !(target instanceof HTMLTextAreaElement)) {
      return;
    }
    if (key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      setDraft(null);
      discard(id);
      cancellingRef.current = true;
      target.blur();
      cancellingRef.current = false;
    } else if (key === "Enter") {
      event.preventDefault();
      target.blur();
    }
  }

  function stepInput(step: TaskStep) {
    return {
      value:
        draft?.id === step.id ? draft.title : (drafts?.[step.id] ?? step.title),
      onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        setDraft({
          id: step.id,
          title: event.target.value.replace(/[\r\n]+/g, " "),
        }),
      onBlur: () => saveStepTitle(step),
      onKeyDown: (event: KeyboardEvent) => handleStepKeyDown(event, step.id),
    };
  }

  return { drafts, discard, remember, stepInput, cancellingRef };
}
