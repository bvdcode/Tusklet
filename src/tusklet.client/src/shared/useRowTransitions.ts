import { useMediaQuery, useTheme } from "@mui/material";
import { useEffect, useState } from "react";

export type RowTransition = "enter" | "exit";

type Row = { id: string };
type RowState<T extends Row> = {
  source: T[] | undefined;
  rows: T[];
  transitions: ReadonlyMap<string, RowTransition>;
  scope: string;
  duration: number;
};

const noTransitions = new Map<string, RowTransition>();

function settled<T extends Row>(
  source: T[] | undefined,
  scope: string,
  duration: number,
): RowState<T> {
  return {
    source,
    rows: source ?? [],
    transitions: noTransitions,
    scope,
    duration,
  };
}

function keepExitingRows<T extends Row>(
  previous: T[],
  next: T[],
  transitions: ReadonlyMap<string, RowTransition>,
) {
  const rows: T[] = [];
  let nextIndex = 0;
  previous.forEach((row, index) => {
    if (transitions.get(row.id) === "exit") {
      while (rows.length < index && nextIndex < next.length) {
        rows.push(next[nextIndex++]);
      }
      rows.push(row);
    }
  });
  return rows.length ? rows.concat(next.slice(nextIndex)) : next;
}

function reconcile<T extends Row>(
  previous: RowState<T>,
  source: T[] | undefined,
  scope: string,
  duration: number,
): RowState<T> {
  if (!source || !previous.source || previous.scope !== scope || !duration) {
    return settled(source, scope, duration);
  }

  const priorIds = new Set(previous.source.map(({ id }) => id));
  const nextIds = new Set(source.map(({ id }) => id));
  const transitions = new Map(previous.transitions);
  let changed = false;
  for (const id of nextIds) {
    if (!priorIds.has(id)) {
      transitions.set(id, "enter");
      changed = true;
    }
  }
  for (const id of priorIds) {
    if (!nextIds.has(id)) {
      transitions.set(id, "exit");
      changed = true;
    }
  }

  return {
    source,
    rows: transitions.size
      ? keepExitingRows(previous.rows, source, transitions)
      : source,
    transitions: changed ? transitions : previous.transitions,
    scope,
    duration,
  };
}

export default function useRowTransitions<T extends Row>(
  source: T[] | undefined,
  scope: string,
) {
  const reducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  const theme = useTheme();
  const duration = reducedMotion ? 0 : theme.transitions.duration.shorter;
  const [state, setState] = useState(() => settled(source, scope, duration));

  if (
    state.source !== source ||
    state.scope !== scope ||
    state.duration !== duration
  ) {
    setState(reconcile(state, source, scope, duration));
  }

  const { transitions } = state;
  useEffect(() => {
    if (!transitions.size) {
      return;
    }
    const timer = window.setTimeout(() => {
      setState((latest) =>
        latest.transitions === transitions
          ? settled(latest.source, latest.scope, latest.duration)
          : latest,
      );
    }, duration);
    return () => window.clearTimeout(timer);
  }, [duration, transitions]);

  return state;
}
