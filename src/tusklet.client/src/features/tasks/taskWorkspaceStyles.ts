import type { SxProps, Theme } from "@mui/material/styles";
import { pageContentWidth, pagePadding } from "../../shared/pageLayout";

export const taskWorkspaceHeading = {
  position: "absolute",
  width: "1px",
  height: "1px",
  clipPath: "inset(50%)",
  overflow: "hidden",
} as const;

export const taskStepToggle = (theme: Theme) => ({
  "& > svg": { transition: theme.transitions.create("transform") },
  '&[aria-expanded="true"] > svg': { transform: "rotate(45deg)" },
  "@media (prefers-reduced-motion: reduce)": {
    "& > svg": { transition: "none" },
  },
});

export const taskChecklistHeader = {
  px: 2,
  mb: 1,
  alignItems: "baseline",
  justifyContent: "space-between",
} as const;

export const taskStepTitle = (completed: boolean) => ({
  p: 0,
  minWidth: 0,
  typography: "body2",
  "& .MuiInputBase-input": { overflowWrap: "anywhere" },
  "&:not(.Mui-focused) .MuiInputBase-input": {
    textDecoration: completed ? "line-through" : undefined,
  },
});

export function taskWorkspaceLayout(detailsOpen: boolean) {
  return (theme: Theme) => {
    const maxListWidth = pageContentWidth(theme);
    const detailsWidth = detailsOpen
      ? "min(50%, calc(448px + var(--tusklet-details-gap)))"
      : "0px";

    return {
      display: "flex",
      flex: 1,
      minHeight: 0,
      "--tusklet-details-gap": theme.spacing(2),
      [theme.breakpoints.up("md")]: {
        display: "grid",
        gridTemplateColumns: `minmax(0, 1fr) minmax(0, ${maxListWidth}) minmax(${detailsWidth}, 1fr)`,
        gridTemplateRows: "minmax(0, 1fr)",
        transition: theme.transitions.create("grid-template-columns", {
          duration: detailsOpen
            ? theme.transitions.duration.enteringScreen
            : theme.transitions.duration.leavingScreen,
          easing: detailsOpen
            ? theme.transitions.easing.easeOut
            : theme.transitions.easing.sharp,
        }),
        "@media (prefers-reduced-motion: reduce)": { transition: "none" },
      },
    };
  };
}

export const taskListColumn = {
  flex: 1,
  gridColumn: 2,
  gridRow: 1,
  minWidth: 0,
  minHeight: 0,
} as const;

export const taskListNotice = {
  mx: { xs: pagePadding.xs, sm: 0 },
  mt: { xs: pagePadding.xs, sm: 0 },
} as const;

export const taskListViewport = {
  flex: "1 1 auto",
  minHeight: 0,
  overflowY: "auto",
  overscrollBehaviorY: "contain",
} as const;

export function taskListFrame(theme: Theme) {
  const { text, background } = (theme.vars ?? theme).palette;

  return {
    position: "relative",
    display: "flex",
    flexDirection: "column",
    minHeight: 0,
    overflow: "hidden",
    "&[hidden]": { display: "none" },
    [theme.breakpoints.down("sm")]: {
      flex: 1,
      border: 0,
      borderRadius: 0,
    },
    "& .os-theme-tusklet": {
      "--os-size": theme.spacing(1),
      "--os-padding-perpendicular": theme.spacing(0.25),
      "--os-padding-axis": theme.spacing(0.25),
      "--os-handle-border-radius": theme.spacing(1),
      "--os-handle-bg": `color-mix(in srgb, ${text.secondary} 75%, ${background.paper})`,
      "--os-handle-bg-hover": text.secondary,
      "--os-handle-bg-active": text.secondary,
      [`${theme.breakpoints.up("md")} and (pointer: fine)`]: {
        "--os-size": theme.spacing(1.5),
      },
    },
  } satisfies SxProps<Theme>;
}
