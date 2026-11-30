import { afterEach, expect, test, vi } from "vitest";
import { parseReminder, suggestedReminder } from "./taskReminderTime";

afterEach(() => vi.useRealTimers());

test("uses the due date morning in the profile zone", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-03-07T18:00:00Z"));
  expect(
    suggestedReminder("2026-03-08", null, "America/Los_Angeles").toISOString(),
  ).toBe("2026-03-08T16:00:00.000Z");
  expect(
    suggestedReminder("2026-03-06", null, "America/Los_Angeles").toISOString(),
  ).toBe("2026-03-08T16:00:00.000Z");
});

test("keeps future imported times and rejects times in the past or skipped by DST", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-03-07T18:00:00Z"));
  const imported = "2026-03-08T19:00:00.000Z";
  expect(
    suggestedReminder(null, imported, "America/Los_Angeles").toISOString(),
  ).toBe(imported);
  expect(parseReminder("2026-03-07T09:00", "America/Los_Angeles")).toBeNull();
  expect(parseReminder("2026-03-08T02:00", "America/Los_Angeles")).toBeNull();
  expect(
    parseReminder("2026-03-08T12:00", "America/Los_Angeles")?.toISOString(),
  ).toBe(imported);
});
