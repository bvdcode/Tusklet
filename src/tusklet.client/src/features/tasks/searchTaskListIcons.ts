import { taskListIconKeywords } from "./taskListIconKeywords";
import type { TaskListIcon } from "./taskListIcons";

function words(value: string): string[] {
  return (
    value
      .normalize("NFD")
      .replace(/(\p{Script=Latin})\p{M}+/gu, "$1")
      .normalize("NFC")
      .toLowerCase()
      .match(/[\p{L}\p{N}\p{M}]+/gu) ?? []
  );
}

export function searchTaskListIcons<
  Icon extends { id: TaskListIcon; label: string },
>(icons: readonly Icon[], query: string) {
  const terms = words(query);
  if (terms.length === 0) {
    return icons;
  }
  return icons
    .flatMap((icon) => {
      const labels = words(icon.label);
      const id = words(icon.id);
      const name = [...labels, ...id];
      const keywords = words(taskListIconKeywords[icon.id] ?? "");
      let score = 0;
      for (const term of terms) {
        if (labels.includes(term)) {
          score += 6;
        } else if (id.includes(term)) {
          score += 5;
        } else if (name.some((word) => word.startsWith(term))) {
          score += 4;
        } else if (keywords.includes(term)) {
          score += 3;
        } else if (keywords.some((word) => word.startsWith(term))) {
          score += 2;
        } else if (
          term.length > 2 &&
          [...name, ...keywords].some((word) => word.includes(term))
        ) {
          score += 1;
        } else {
          return [];
        }
      }
      return [{ icon, score }];
    })
    .sort((a, b) => b.score - a.score)
    .map(({ icon }) => icon);
}
