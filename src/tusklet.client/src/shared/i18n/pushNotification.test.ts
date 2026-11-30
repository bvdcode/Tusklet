import { expect, test, vi } from "vitest";
import { pushNotification, pushNotificationPath } from "./pushNotification";

const start = "2026-10-01T11:15:00Z";
const event = {
  type: "signIn",
  language: "ru",
  occurredAt: start,
};

test("formats the sign-in on a closed app using the account language", () => {
  const message = pushNotification(event);
  expect(message?.title).toBe("Новый вход");
  expect(message?.options.lang).toBe("ru");
  expect(message?.options.badge).toBe("/icons/tusklet-badge-96.png");
  expect(message?.options.body).not.toContain("{{");
});

test("automatic language uses the receiving browser", () => {
  const spy = vi
    .spyOn(navigator, "languages", "get")
    .mockReturnValue(["es-MX"]);
  try {
    expect(pushNotification({ ...event, language: "auto" })?.title).toBe(
      "Nuevo inicio de sesión",
    );
  } finally {
    spy.mockRestore();
  }
});

test("ignores malformed events", () => {
  expect(pushNotification({ ...event, occurredAt: "invalid" })).toBeNull();
  expect(pushNotification({ type: "other" })).toBeNull();
});

test("opens the task from a localized task reminder", () => {
  const taskId = "4a73b865-36c1-4a78-92f5-fbb627a21b78";
  const message = pushNotification({
    type: "taskReminder",
    language: "ru",
    taskId,
    title: "Buy paper",
  });
  expect(message?.title).toBe("Напоминание о задаче");
  expect(message?.options.body).toBe("Buy paper");
  const options = message?.options;
  expect(
    pushNotificationPath(options && "data" in options ? options.data : null),
  ).toBe(`/tasks/${taskId}`);
  expect(pushNotificationPath({ taskId: "//example.com" })).toBe("/profile");
});

test("groups the daily counts and opens the matching due filter", () => {
  const event = {
    type: "reminderDigest",
    language: "ru",
    today: 2,
    overdue: 3,
  };
  const message = pushNotification(event);
  expect(message?.options.body).toBe("Срок сегодня: 2 · Просрочено: 3");
  expect(pushNotificationPath({ due: "today-and-overdue" })).toBe(
    "/tasks?due=today-and-overdue",
  );
  expect(pushNotification({ ...event, today: 0, overdue: 0 })).toBeNull();
});
