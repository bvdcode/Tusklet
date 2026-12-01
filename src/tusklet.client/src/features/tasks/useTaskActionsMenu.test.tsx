import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
} from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import useTaskActionsMenu from "./useTaskActionsMenu";

const touch = {
  pointerId: 1,
  pointerType: "touch",
  isPrimary: true,
  clientX: 80,
  clientY: 90,
};

function renderTaskRow() {
  const { container, getByRole } = render(
    <ul>
      <li data-item-index="0">
        <button data-task-id="task">Review schedule</button>
      </li>
    </ul>,
  );
  const { result } = renderHook(() => useTaskActionsMenu(container));
  return {
    result,
    task: getByRole("button", { name: "Review schedule" }),
    scroller: container,
  };
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

test("a long touch opens the task menu and consumes the resulting click", () => {
  vi.useFakeTimers();
  const { result, task } = renderTaskRow();
  fireEvent.pointerDown(task, touch);
  act(() => vi.advanceTimersByTime(500));
  expect(result.current.target).toEqual({
    taskId: "task",
    position: { left: 80, top: 90 },
  });
  fireEvent.pointerUp(task, touch);
  const { getByRole } = render(<button>Menu backdrop</button>);
  const backdrop = getByRole("button", { name: "Menu backdrop" });
  expect(fireEvent.click(backdrop, { detail: 1 })).toBe(false);
  expect(fireEvent.click(task, { detail: 1 })).toBe(true);
});

test("moving, scrolling or releasing cancels a pending long touch", () => {
  vi.useFakeTimers();
  const { result, task, scroller } = renderTaskRow();
  fireEvent.pointerDown(task, touch);
  fireEvent.pointerMove(task, { ...touch, clientY: touch.clientY + 20 });
  act(() => vi.advanceTimersByTime(500));
  expect(result.current.target).toBeNull();
  fireEvent.pointerDown(task, touch);
  fireEvent.scroll(scroller);
  act(() => vi.advanceTimersByTime(500));
  expect(result.current.target).toBeNull();
  fireEvent.pointerDown(task, touch);
  fireEvent.pointerUp(task, touch);
  act(() => vi.advanceTimersByTime(500));
  expect(result.current.target).toBeNull();
});
