import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import useRowTransitions from "./useRowTransitions";

type Row = { id: string };
type Input = { rows: Row[] | undefined; scope: string };
const first = { id: "first" };
const second = { id: "second" };
const third = { id: "third" };

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

test("animates real additions and retains deleted rows in place until they exit", () => {
  vi.useFakeTimers();
  const { result, rerender } = renderHook(
    ({ rows, scope }: Input) => useRowTransitions(rows, scope, 200),
    { initialProps: { rows: undefined, scope: "active" } as Input },
  );

  rerender({ rows: [first, second], scope: "active" });
  expect(result.current.transitions.size).toBe(0);

  rerender({ rows: [second, third], scope: "active" });
  expect(result.current.rows).toEqual([first, second, third]);
  expect(result.current.transitions.get(first.id)).toBe("exit");
  expect(result.current.transitions.get(third.id)).toBe("enter");

  act(() => vi.advanceTimersByTime(result.current.duration));
  expect(result.current.rows).toEqual([second, third]);
  expect(result.current.transitions.size).toBe(0);
});

test("switching the list scope settles the rows immediately", () => {
  const { result, rerender } = renderHook(
    ({ rows, scope }: Input) => useRowTransitions(rows, scope, 200),
    { initialProps: { rows: [first, second], scope: "active" } as Input },
  );

  rerender({ rows: [second], scope: "active" });
  expect(result.current.transitions.get(first.id)).toBe("exit");

  rerender({ rows: [third], scope: "archived" });
  expect(result.current.rows).toEqual([third]);
  expect(result.current.transitions.size).toBe(0);
});

test("moves a task above its neighbors without displacing the old row before it exits", () => {
  vi.useFakeTimers();
  const completed = { id: "completed:third", itemId: third.id };
  const open = { id: "open:third", itemId: third.id };
  const { result, rerender } = renderHook(
    (rows: Row[]) => useRowTransitions(rows, "tasks", 300),
    { initialProps: [first, second, completed] },
  );

  rerender([open, first, second]);
  expect(result.current.rows).toEqual([open, first, second, completed]);
  expect(result.current.transitions.get(completed.id)).toBe("exit");
  expect(result.current.transitions.get(open.id)).toBe("enter");

  rerender([first, second, completed]);
  expect(result.current.rows).toEqual([open, first, second, completed]);
  expect(result.current.transitions.get(open.id)).toBe("exit");
  expect(result.current.transitions.get(completed.id)).toBe("enter");
  act(() => vi.advanceTimersByTime(result.current.duration));
  expect(result.current.rows).toEqual([first, second, completed]);
});

test("an edited sort field does not animate a task that stayed in place", () => {
  const original = { id: "third:today", itemId: third.id };
  const updated = { id: "third:tomorrow", itemId: third.id };
  const { result, rerender } = renderHook(
    (rows: Row[]) => useRowTransitions(rows, "tasks", 300),
    { initialProps: [first, original, second] },
  );
  rerender([first, updated, second]);
  expect(result.current.rows).toEqual([first, updated, second]);
  expect(result.current.transitions.size).toBe(0);
});
