const menuButton = " .MuiListItemSecondaryAction-root button";
const visible = { opacity: 1, pointerEvents: "auto" } as const;

export const taskListActionRow = {
  [`&${menuButton}:not([aria-expanded="true"])`]: {
    opacity: 0,
    pointerEvents: "none",
  },
  [`&:has(:focus-visible)${menuButton}`]: visible,
  "@media (hover: hover)": {
    [`&:hover${menuButton}`]: visible,
  },
  "@media (pointer: coarse)": {
    userSelect: "none",
    WebkitTouchCallout: "none",
  },
} as const;
