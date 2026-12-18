import { useEffect, useState } from "react";

export type RowTransition = "enter" | "exit";

type Row = { id: string; itemId?: string };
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
  const before = new Map<string, T[]>();
  let pending: T[] = [];
  for (const row of previous) {
    if (transitions.get(row.id) === "exit") {
      pending.push(row);
    } else if (pending.length) {
      before.set(row.id, pending);
      pending = [];
    }
  }
  if (!before.size && !pending.length) {
    return next;
  }
  return next
    .flatMap((row) => {
      const exiting = before.get(row.id);
      return exiting ? [...exiting, row] : row;
    })
    .concat(pending);
}

function sameItem(row: Row, other: Row | undefined) {
  return row.itemId !== undefined && row.itemId === other?.itemId;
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
  for (const [index, row] of source.entries()) {
    if (!priorIds.has(row.id) && !sameItem(row, previous.source[index])) {
      transitions.set(row.id, "enter");
      changed = true;
    }
  }
  for (const [index, row] of previous.source.entries()) {
    if (!nextIds.has(row.id) && !sameItem(row, source[index])) {
      transitions.set(row.id, "exit");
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
  duration: number,
) {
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
