import type { VirtuosoHandle } from "react-virtuoso";

export function scrollToFirstTask(
  list: VirtuosoHandle | null,
  reducedMotion: boolean,
) {
  list?.scrollToIndex({
    index: 0,
    align: "start",
    behavior: reducedMotion ? "auto" : "smooth",
  });
}

export function scrollTasks(
  scroller: HTMLElement,
  top: number,
  reducedMotion: boolean,
) {
  scroller.scrollTo({
    top,
    behavior: reducedMotion ? "instant" : "smooth",
  });
}
