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
