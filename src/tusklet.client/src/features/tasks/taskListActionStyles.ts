import type { Theme } from "@mui/material/styles";

const actionWidth = "3.25rem";
const rowGutter = 2;
const rowButton = "& > .MuiListItemButton-root";
const menu = "& > .MuiListItemSecondaryAction-root";
const count = ".MuiTypography-caption";
const buttonWithoutCount = `${rowButton}:not(:has(${count}))`;

export const taskListCount = {
  flexShrink: 0,
  width: actionWidth,
  textAlign: "center",
  marginInlineStart: "auto",
  marginInlineEnd: -rowGutter,
} as const;

const showActions = {
  [`& ${count}`]: { opacity: 0 },
  [`${menu} button`]: { opacity: 1, pointerEvents: "auto" },
  [buttonWithoutCount]: { paddingInlineEnd: actionWidth },
} as const;

export function taskSidebarActionRow(theme: Theme) {
  const duration = theme.transitions.duration.shorter;

  return {
    [rowButton]: { paddingInlineEnd: theme.spacing(rowGutter) },
    [menu]: {
      insetInlineEnd: 0,
      width: actionWidth,
      display: "grid",
      placeItems: "center",
      pointerEvents: "none",
    },
    [`${menu} button`]: { opacity: 0 },
    '&:has([role="button"]:focus-visible, button:focus-visible, button[aria-expanded="true"])':
      showActions,
    "@media (hover: hover)": {
      "&:hover": showActions,
    },
    "@media (pointer: coarse)": {
      userSelect: "none",
      WebkitTouchCallout: "none",
    },
    "@media (prefers-reduced-motion: no-preference)": {
      [`${menu} button, & ${count}`]: {
        transition: theme.transitions.create("opacity", { duration }),
      },
      [buttonWithoutCount]: {
        transition: theme.transitions.create(
          ["background-color", "padding-inline-end"],
          { duration },
        ),
      },
    },
  };
}

export const taskListDropRow = {
  '&[data-drop-placement="before"]::before, &[data-drop-placement="after"]::before':
    {
      content: '""',
      position: "absolute",
      insetInline: 0,
      zIndex: 1,
      borderTop: 2,
      borderColor: "primary.main",
      pointerEvents: "none",
    },
  '&[data-drop-placement="before"]::before': { insetBlockStart: 0 },
  '&[data-drop-placement="after"]::before': { insetBlockEnd: 0 },
  '&[data-drop-placement="move"]': { bgcolor: "action.selected" },
} as const;
