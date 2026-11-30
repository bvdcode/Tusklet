import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, test, vi } from "vitest";
import "../../shared/i18n";
import TaskTextEditor from "./TaskTextEditor";

afterEach(cleanup);

test("shows an editable placeholder in an empty note", async () => {
  const save = vi.fn().mockResolvedValue(undefined);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <TaskTextEditor field="note" value="" onSave={(value) => save(value)} />
    </QueryClientProvider>,
  );

  const note = screen.getByRole("textbox", { name: "Note" });
  expect(screen.getByPlaceholderText("Add a note…")).toBe(note);
  expect(note).toHaveProperty("value", "");
  fireEvent.blur(note);
  expect(save).not.toHaveBeenCalled();
  fireEvent.change(note, { target: { value: "A first note" } });
  fireEvent.blur(note);
  await waitFor(() => expect(save).toHaveBeenCalledWith("A first note"));
});

test("opens links separately from editing and keeps the note editable in place", async () => {
  const url = "https://example.com/models/part(2)?view=detail#profileId-42";
  const initialNote = `Review the release notes.\n\nSee (${url}).`;
  const save = vi.fn();

  function Note() {
    const [value, setValue] = useState(initialNote);
    return (
      <TaskTextEditor
        field="note"
        value={value}
        onSave={(next) => {
          save(next);
          setValue(next);
          return Promise.resolve();
        }}
      />
    );
  }

  render(
    <QueryClientProvider client={new QueryClient()}>
      <Note />
    </QueryClientProvider>,
  );

  const link = screen.getByRole("link", { name: url });
  expect(link.getAttribute("href")).toBe(url);
  expect(link.getAttribute("target")).toBe("_blank");
  link.addEventListener("click", (event) => event.preventDefault(), {
    once: true,
  });
  fireEvent.click(link);
  expect(screen.queryByRole("textbox", { name: "Note" })).toBeNull();

  fireEvent.click(screen.getByText(/Review the release notes/));
  const note = screen.getByRole("textbox", { name: "Note" });
  expect(note).toHaveProperty("value", initialNote);
  expect(document.activeElement).toBe(note);
  fireEvent.keyDown(note, { key: "Escape" });
  const label = screen.getByRole("button", { name: "Note" });
  expect(document.activeElement).toBe(label);
  expect(screen.getByRole("link", { name: url })).toBeTruthy();
  expect(save).not.toHaveBeenCalled();

  fireEvent.click(label);
  const editor = screen.getByRole("textbox", { name: "Note" });
  const next = `${initialNote}\n\nOne more line.`;
  fireEvent.change(editor, { target: { value: next } });
  fireEvent.keyDown(editor, { key: "Enter", ctrlKey: true });
  await waitFor(() => expect(save).toHaveBeenCalledWith(next));
  expect(await screen.findByRole("link", { name: url })).toBeTruthy();
  expect(screen.getByText(/One more line/)).toBeTruthy();
});
