import ArrowUpwardRounded from "@mui/icons-material/ArrowUpwardRounded";
import { Box, Fab, Slide, useMediaQuery } from "@mui/material";
import { useTheme } from "@mui/material/styles";
import { useTranslation } from "react-i18next";
import { taskFloatingBottom } from "./taskWorkspaceStyles";

export default function ScrollToTopButton({
  scroller,
  onScrollToTop,
  visible,
}: {
  scroller: HTMLElement | null;
  visible: boolean;
  onScrollToTop: (reducedMotion: boolean) => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const reducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  return (
    <Box
      sx={{
        position: "absolute",
        insetInlineEnd: { xs: 0, sm: theme.spacing(2.5) },
        insetInlineStart: { xs: 0, sm: "auto" },
        bottom: taskFloatingBottom,
        zIndex: "fab",
        display: "flex",
        justifyContent: "center",
        pointerEvents: "none",
      }}
    >
      <Slide
        container={scroller?.parentElement}
        direction="up"
        in={visible}
        mountOnEnter
        unmountOnExit
        timeout={reducedMotion ? 0 : undefined}
      >
        <Fab
          size="small"
          aria-label={t("common.backToTop")}
          tabIndex={visible ? 0 : -1}
          onClick={() => onScrollToTop(reducedMotion)}
          sx={{
            bgcolor: "background.paper",
            color: "text.secondary",
            border: 1,
            borderColor: "divider",
            boxShadow: 1,
            pointerEvents: "auto",
            "&:hover": { bgcolor: "background.default", color: "primary.main" },
          }}
        >
          <ArrowUpwardRounded />
        </Fab>
      </Slide>
    </Box>
  );
}
