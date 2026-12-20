import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { useToday } from "./taskCalendar";
import { getShortcutDate, type TaskDueDateShortcut } from "./taskDueDate";

afterEach(() => {
  vi.useRealTimers();
});

test("updates the account date at midnight across a daylight saving change", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2027-03-14T07:59:59Z"));
  const { result, unmount } = renderHook(() => useToday("America/Los_Angeles"));
  expect(result.current).toBe("2027-03-13");
  act(() => {
    vi.advanceTimersByTime(1000);
  });
  expect(result.current).toBe("2027-03-14");
  act(() => {
    vi.advanceTimersByTime(23 * 60 * 60 * 1000);
  });
  expect(result.current).toBe("2027-03-15");
  unmount();
});

test("resolves each shortcut from the current local calendar date", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 0, 31, 23, 45));
  const shortcut = (name: TaskDueDateShortcut) =>
    getShortcutDate(name, Intl.DateTimeFormat().resolvedOptions().timeZone);

  expect(shortcut("none")).toBe("");
  expect(shortcut("today")).toBe("2026-01-31");
  expect(shortcut("tomorrow")).toBe("2026-02-01");
  expect(shortcut("week")).toBe("2026-02-07");
  expect(shortcut("month")).toBe("2026-02-28");
  expect(shortcut("twoMonths")).toBe("2026-03-31");
  expect(shortcut("halfYear")).toBe("2026-07-31");
  expect(shortcut("year")).toBe("2027-01-31");

  vi.setSystemTime(new Date(2026, 1, 1, 0, 15));
  expect(shortcut("tomorrow")).toBe("2026-02-02");

  vi.setSystemTime(new Date(2028, 1, 29, 12));
  expect(shortcut("year")).toBe("2029-02-28");
});

test("uses the account calendar on either side of midnight", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-18T18:00:00Z"));
  expect(getShortcutDate("today", "Pacific/Kiritimati")).toBe("2026-12-19");
  expect(getShortcutDate("today", "America/Los_Angeles")).toBe("2026-12-18");
  expect(getShortcutDate("week", "Pacific/Kiritimati")).toBe("2026-12-26");
});
