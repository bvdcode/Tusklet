import type { Theme } from "@mui/material/styles";

const menuButton = " .MuiListItemSecondaryAction-root button";
const rowButton = " > .MuiListItemButton-root";
const actionFocus = ":has(button:focus-visible, [role='button']:focus-visible)";
const visible = { opacity: 1, pointerEvents: "auto" } as const;

const taskListActionRow = {
  [`&${menuButton}:not([aria-expanded="true"])`]: {
    opacity: 0,
    pointerEvents: "none",
  },
  [`&${actionFocus}${menuButton}`]: visible,
  "@media (hover: hover)": {
    [`&:hover${menuButton}`]: visible,
  },
  "@media (pointer: coarse)": {
    userSelect: "none",
    WebkitTouchCallout: "none",
  },
} as const;

export function taskSidebarActionRow(theme: Theme) {
  const actionPadding = { paddingInlineEnd: theme.spacing(6) };
  const duration = theme.transitions.duration.shorter;

  return {
    ...taskListActionRow,
    [`&${rowButton}`]: {
      paddingInlineEnd: theme.spacing(2),
      transition: theme.transitions.create(
        ["background-color", "padding-inline-end"],
        { duration },
      ),
    },
    [`&${menuButton}`]: {
      transition: theme.transitions.create(["background-color", "opacity"], {
        duration,
      }),
    },
    [`&${actionFocus}${rowButton}, &:has(button[aria-expanded="true"])${rowButton}`]:
      actionPadding,
    "@media (hover: hover)": {
      ...taskListActionRow["@media (hover: hover)"],
      [`&:hover${rowButton}`]: actionPadding,
    },
    "@media (prefers-reduced-motion: reduce)": {
      [`&${rowButton}, &${menuButton}`]: { transition: "none" },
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
