import { collapseClasses } from "@mui/material/Collapse";
import type { SxProps, Theme } from "@mui/material/styles";
import {
  pageContentWidth,
  pageMaxWidth,
  pagePadding,
} from "../../shared/pageLayout";

export const taskSidebarWidth = "15.5rem";
export const taskSidebarGap = "1rem";
const taskSidebarTrackWidth = `calc(${taskSidebarWidth} + ${taskSidebarGap})`;
const taskDetailsWidth = "448px";

export function taskSidebarMedia(theme: Theme) {
  const workspace = theme.breakpoints.values[pageMaxWidth];
  return `@media (min-width: calc(${workspace}px + ${taskSidebarTrackWidth} * 2))`;
}

export const taskWorkspaceHeading = {
  position: "absolute",
  width: "1px",
  height: "1px",
  clipPath: "inset(50%)",
  overflow: "hidden",
} as const;

export const taskStepToggle = (theme: Theme) => ({
  "& svg": { transition: theme.transitions.create("transform") },
  '&[aria-expanded="true"] svg': { transform: "rotate(45deg)" },
  "@media (prefers-reduced-motion: reduce)": {
    "& svg": { transition: "none" },
  },
});

export const taskStepTitle = (completed: boolean) => ({
  p: 0,
  minWidth: 0,
  typography: "body2",
  "& .MuiInputBase-input": { overflowWrap: "anywhere" },
  "&:not(.Mui-focused) .MuiInputBase-input": {
    textDecoration: completed ? "line-through" : undefined,
  },
});

export function taskWorkspaceLayout(detailsOpen: boolean, sidebar: boolean) {
  return (theme: Theme) => {
    const maxListWidth = pageContentWidth(theme);
    const detailsWidth = detailsOpen
      ? `min(50%, calc(${taskDetailsWidth} + var(--tusklet-details-gap)))`
      : "0px";
    const sidebarTrack = detailsOpen ? "minmax(0px, 0fr)" : "minmax(0px, 1fr)";
    const contentTracks = `minmax(0, ${maxListWidth}) minmax(${detailsWidth}, 1fr)`;

    return {
      display: "flex",
      flex: 1,
      minHeight: 0,
      "--tusklet-details-gap": taskSidebarGap,
      [theme.breakpoints.up("md")]: {
        display: "grid",
        gridTemplateColumns: `${sidebarTrack} ${contentTracks}`,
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
      ...(detailsOpen && {
        [taskSidebarMedia(theme)]: {
          gridTemplateColumns: `minmax(${sidebar ? taskSidebarTrackWidth : "0px"}, 1fr) ${contentTracks}`,
        },
      }),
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

export const taskListRowHeight = 64;

export const taskRowMotion = (theme: Theme) => ({
  [`& > .${collapseClasses.wrapper}`]: {
    transition: theme.transitions.create(["opacity", "transform"], {
      duration: theme.transitions.duration.shorter,
    }),
    '[data-row-transition="exit"] &': {
      opacity: 0,
      transform: `translateX(${theme.spacing(-2)})`,
    },
    "@media (prefers-reduced-motion: reduce)": {
      transition: theme.transitions.create("opacity", {
        duration: theme.transitions.duration.shortest,
      }),
      '[data-row-transition="exit"] &': { transform: "none" },
    },
  },
});

export const taskListRowIcon = (theme: Theme) => ({
  minWidth: { xs: theme.spacing(7), sm: theme.spacing(8) },
  flexShrink: 0,
  justifyContent: "center",
});

export const taskListRowContent = {
  minWidth: 0,
  minHeight: taskListRowHeight,
  display: { xs: "grid", sm: "flex" },
  gridTemplateColumns: "minmax(0, 1fr)",
  alignContent: "center",
  gap: { xs: 0, sm: 1 },
  pl: 0,
  pr: { xs: 1.5, sm: 2.5 },
} as const;

export const taskFloatingBottom = (theme: Theme) =>
  `calc(${theme.spacing(2)} + env(safe-area-inset-bottom, 0px))`;

export function taskFloatingSpace(theme: Theme) {
  const clearance = `calc(${taskFloatingBottom(theme)} + ${theme.spacing(6)})`;
  return {
    scrollPaddingBottom: clearance,
    "&::after": { content: '""', display: "block", height: clearance },
  };
}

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
