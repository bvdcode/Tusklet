import { expect, test } from "vitest";
import { searchTaskListIcons } from "./searchTaskListIcons";
import type { TaskListIcon } from "./taskListIcons";

const icons = [
  { id: "Code", label: "Код" },
  { id: "Software", label: "Софт" },
  { id: "Terminal", label: "Терминал" },
  { id: "Pets", label: "Питомцы" },
  { id: "Dog", label: "Собака" },
  { id: "Cat", label: "Кошка" },
  { id: "Pig", label: "Поросёнок" },
  { id: "Animals", label: "Животные" },
  { id: "Coffee", label: "Кофе" },
  { id: "Cafe", label: "Кафе" },
  { id: "ThreeD", label: "Impression 3D" },
] satisfies { id: TaskListIcon; label: string }[];

test.each([
  ["dev", "Code"],
  ["  SOF  ", "Software"],
  ["cod", "Code"],
  ["software", "Software"],
  ["terminal bash", "Terminal"],
  ["соба", "Dog"],
  ["кошка", "Cat"],
  ["piglet", "Pig"],
  ["хрю", "Pig"],
  ["поросенок", "Pig"],
  ["animal", "Animals"],
  ["животные", "Animals"],
  ["КОФЕ", "Coffee"],
  ["café", "Cafe"],
  ["3d-print", "ThreeD"],
])("finds %s using translated labels, keywords and prefixes", (query, id) => {
  expect(searchTaskListIcons(icons, query)[0]?.id).toBe(id);
});

test("keeps the catalog order for an empty search and omits unrelated icons", () => {
  expect(searchTaskListIcons(icons, "")).toBe(icons);
  expect(searchTaskListIcons(icons, "dog coffeeshop")).toEqual([]);
});
