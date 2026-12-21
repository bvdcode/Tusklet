import { useRef, useState, type ChangeEvent, type KeyboardEvent } from "react";
import type { TaskStep } from "./tasksApi";
import type useTaskChecklist from "./useTaskChecklist";
import useTaskDrafts from "./useTaskDrafts";

export default function useStepDrafts(
  draftId: string,
  checklist: ReturnType<typeof useTaskChecklist>,
) {
  const [draft, setDraft] = useState<{ id: string; title: string } | null>(
    null,
  );
  const cancellingRef = useRef(false);
  const { drafts, discard, remember } = useTaskDrafts(draftId);

  function discardStep(id: string) {
    discard(`step:${id}`);
  }

  function saveStepTitle(step: TaskStep) {
    if (cancellingRef.current || checklist.stepPending(step.id).renaming) {
      return;
    }
    const next = (
      draft?.id === step.id ? draft.title : drafts?.[`step:${step.id}`]
    )?.trim();
    setDraft(null);
    if (!next || next === step.title) {
      discardStep(step.id);
      return;
    }
    checklist.mutate(
      { type: "rename", stepId: step.id, title: next },
      remember(`step:${step.id}`, next),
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
      discardStep(id);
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
        draft?.id === step.id
          ? draft.title
          : (drafts?.[`step:${step.id}`] ?? step.title),
      onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        setDraft({
          id: step.id,
          title: event.target.value.replace(/[\r\n]+/g, " "),
        }),
      onBlur: () => saveStepTitle(step),
      onKeyDown: (event: KeyboardEvent) => handleStepKeyDown(event, step.id),
    };
  }

  return {
    addDraft: drafts?.add,
    discardNewStep: () => discard("add"),
    rememberNewStep: (title: string) => remember("add", title),
    discardStep,
    stepInput,
    cancellingRef,
  };
}
