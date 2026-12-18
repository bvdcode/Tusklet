import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Popover,
  Stack,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs";
import { DateCalendar } from "@mui/x-date-pickers/DateCalendar";
import { LocalizationProvider } from "@mui/x-date-pickers/LocalizationProvider";
import { useUserPreferences } from "../accounts/userPreferences";
import { dayjs } from "./taskCalendar";
import "dayjs/locale/ar";
import "dayjs/locale/bn";
import "dayjs/locale/es";
import "dayjs/locale/fr";
import "dayjs/locale/hi";
import "dayjs/locale/id";
import "dayjs/locale/pt";
import "dayjs/locale/ru";
import "dayjs/locale/ur";
import "dayjs/locale/zh-cn";
import { useId } from "react";
import { useTranslation } from "react-i18next";
import DueDateShortcutButtons from "./DueDateShortcutButtons";
import { getShortcutDate } from "./taskDueDate";

const pickerPaper = {
  width: 320,
  backgroundImage: "none",
};

export default function TaskDueDatePicker({
  id,
  anchor,
  value,
  saving,
  onSave,
  onClose,
}: {
  id: string;
  anchor: HTMLElement;
  value: string | null;
  saving: boolean;
  onSave: (date: string | null) => void;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const {
    preferences: { timeZone },
  } = useUserPreferences();
  const phone = useMediaQuery(theme.breakpoints.down("sm"));
  const edge = theme.direction === "rtl" ? "left" : "right";
  const title = useId();
  const language =
    i18n.resolvedLanguage === "zh-Hans" ? "zh-cn" : i18n.resolvedLanguage;

  const close = saving ? undefined : onClose;
  const picker = (
    <>
      <DialogContent sx={{ px: { xs: 1.5, sm: 2 }, py: 1.5 }}>
        <Stack spacing={1} useFlexGap>
          <LocalizationProvider
            dateAdapter={AdapterDayjs}
            adapterLocale={language}
            localeText={{
              previousMonth: t("tasks.calendar.previousMonth"),
              nextMonth: t("tasks.calendar.nextMonth"),
              calendarViewSwitchingButtonAriaLabel: (view) => {
                switch (view) {
                  case "day":
                    return t("tasks.calendar.chooseYear");
                  case "month":
                  case "year":
                    return t("tasks.calendar.chooseDay");
                }
              },
            }}
          >
            <DateCalendar
              timezone={timeZone}
              value={value ? dayjs.tz(value, timeZone) : null}
              views={["year", "day"]}
              openTo="day"
              disabled={saving}
              onChange={(date, selection) => {
                if (date && selection === "finish") {
                  onSave(date.format("YYYY-MM-DD"));
                }
              }}
              slotProps={{ calendarHeader: { sx: { px: 0, mt: 0 } } }}
              sx={{
                width: "100%",
                height: "auto",
                "& .MuiDayCalendar-slideTransition": {
                  minHeight: 0,
                  display: "grid",
                  "& > *": { position: "relative", gridArea: "1 / 1" },
                },
                "& .MuiYearCalendar-root": { maxWidth: "100%" },
              }}
            />
          </LocalizationProvider>
          <DueDateShortcutButtons
            disabled={saving}
            onSelect={(shortcut) => onSave(getShortcutDate(shortcut, timeZone))}
          />
        </Stack>
      </DialogContent>
      {(value || phone) && (
        <DialogActions
          sx={{
            px: { xs: 1.5, sm: 2 },
            pt: 0,
            justifyContent: value ? "space-between" : undefined,
          }}
        >
          {value && (
            <Button size="small" disabled={saving} onClick={() => onSave(null)}>
              {t("tasks.clearDueDate")}
            </Button>
          )}
          {phone && (
            <Button size="small" disabled={saving} onClick={onClose}>
              {t("common.cancel")}
            </Button>
          )}
        </DialogActions>
      )}
    </>
  );

  if (phone) {
    return (
      <Dialog
        open
        onClose={close}
        aria-labelledby={title}
        maxWidth={false}
        slotProps={{
          paper: {
            id,
            sx: {
              ...pickerPaper,
              mx: 1,
              maxWidth: `calc(100% - ${theme.spacing(2)})`,
            },
          },
        }}
      >
        <DialogTitle id={title} sx={{ px: 1.5, pt: 1.5, pb: 0 }}>
          {t("tasks.dueDate")}
        </DialogTitle>
        {picker}
      </Dialog>
    );
  }

  return (
    <Popover
      open
      anchorEl={anchor}
      onClose={close}
      disableScrollLock
      anchorOrigin={{ vertical: "bottom", horizontal: edge }}
      transformOrigin={{ vertical: "top", horizontal: edge }}
      slotProps={{
        paper: {
          id,
          role: "dialog",
          "aria-label": t("tasks.dueDate"),
          sx: pickerPaper,
        },
      }}
    >
      {picker}
    </Popover>
  );
}
