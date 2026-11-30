import { expect, test, vi } from "vitest";
import { signInNotification } from "./signInNotification";

const start = "2026-10-01T11:15:00Z";
const event = {
  type: "signIn",
  language: "ru",
  occurredAt: start,
};

test("formats the sign-in on a closed app using the account language", () => {
  const message = signInNotification(event);
  expect(message?.title).toBe("Новый вход");
  expect(message?.options.lang).toBe("ru");
  expect(message?.options.body).not.toContain("{{");
});

test("automatic language uses the receiving browser", () => {
  const spy = vi
    .spyOn(navigator, "languages", "get")
    .mockReturnValue(["es-MX"]);
  try {
    expect(signInNotification({ ...event, language: "auto" })?.title).toBe(
      "Nuevo inicio de sesión",
    );
  } finally {
    spy.mockRestore();
  }
});

test("ignores malformed events", () => {
  expect(signInNotification({ ...event, occurredAt: "invalid" })).toBeNull();
  expect(signInNotification({ type: "other" })).toBeNull();
});
