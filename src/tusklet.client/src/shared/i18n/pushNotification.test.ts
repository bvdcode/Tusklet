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

test("names the actor and links to the completed task", () => {
  const taskId = "4a73b865-36c1-4a78-92f5-fbb627a21b78";
  const event = {
    type: "taskCompletion",
    language: "ru",
    taskId,
    title: "Купить бумагу",
  };
  const message = pushNotification({ ...event, actor: "Alex" });
  expect(message?.title).toBe("Задача выполнена");
  expect(message?.options.body).toBe("Купить бумагу\nОтметка от Alex");
  const options = message?.options;
  expect(
    pushNotificationPath(options && "data" in options ? options.data : null),
  ).toBe(`/tasks/${taskId}`);
  expect(pushNotification(event)).toBeNull();
});

test("names the shopping list, new item and author", () => {
  const taskId = "4a73b865-36c1-4a78-92f5-fbb627a21b78";
  const event = {
    type: "taskCreation",
    language: "ru",
    taskId,
    title: "Молоко",
    actor: "Alex",
  };
  const message = pushNotification({ ...event, list: "Покупки" });
  expect(message?.title).toBe("Новая задача в «Покупки»");
  expect(message?.options.body).toBe("Молоко\nДобавлено пользователем Alex");
  const options = message?.options;
  expect(
    pushNotificationPath(options && "data" in options ? options.data : null),
  ).toBe(`/tasks/${taskId}`);
  expect(pushNotification(event)).toBeNull();
});

test.each([
  ["en", 0, 248, "248 overdue tasks", "overdue"],
  ["en", 1, 0, "1 task due today", "today"],
  ["en", 0, 1, "1 overdue task", "overdue"],
  [
    "ru",
    2,
    3,
    "2 задачи на сегодня · 3 просроченные задачи",
    "today-and-overdue",
  ],
  ["ru", 0, 248, "248 просроченных задач", "overdue"],
] as const)(
  "labels daily counts in %s (%i due today, %i overdue)",
  (language, today, overdue, body, due) => {
    const message = pushNotification({
      type: "reminderDigest",
      language,
      today,
      overdue,
    });
    expect(message?.options.body).toBe(body);
    const options = message?.options;
    expect(
      pushNotificationPath(options && "data" in options ? options.data : null),
    ).toBe(`/tasks?due=${due}`);
  },
);

test("omits an empty task summary", () => {
  expect(
    pushNotification({
      type: "reminderDigest",
      language: "ru",
      today: 0,
      overdue: 0,
    }),
  ).toBeNull();
});
