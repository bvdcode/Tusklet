import { expect, test } from "vitest";
import { taskNoteParts } from "./taskNoteLinks";

test("links web addresses without consuming note punctuation or line breaks", () => {
  const first = "https://example.com/models/part(2)?view=detail#profileId-42";
  const second = "http://[::1]:8080/path";
  const text = `See (${first}), then [${second}].\nKeep this line. `;
  const parts = taskNoteParts(text);

  expect(parts.flatMap(({ href }) => (href ? [href] : []))).toEqual([
    first,
    second,
  ]);
  expect(parts.map(({ text }) => text).join("")).toBe(text);
});

test("treats malformed addresses and other protocols as plain text", () => {
  const text = "https://:bad javascript:alert(1) file:///example";
  expect(taskNoteParts(text)).toEqual([{ text, index: 0 }]);
});
