import { Button } from "@mui/material";
import { useSnackbar, type SnackbarKey } from "notistack";
import { useCallback, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";

export default function useTaskUndoNotice() {
  const { t } = useTranslation();
  const { enqueueSnackbar, closeSnackbar } = useSnackbar();
  const notices = useRef(new Map<string, SnackbarKey>());
  const mounted = useRef(false);

  useEffect(() => {
    const current = notices.current;
    mounted.current = true;
    return () => {
      mounted.current = false;
      for (const key of current.values()) {
        closeSnackbar(key);
      }
      current.clear();
    };
  }, [closeSnackbar]);

  const dismiss = useCallback(
    (id: string) => {
      const key = notices.current.get(id);
      if (key !== undefined) {
        notices.current.delete(id);
        closeSnackbar(key);
      }
    },
    [closeSnackbar],
  );

  const show = useCallback(
    (id: string, message: string, undo: () => void) => {
      if (!mounted.current) {
        return;
      }
      dismiss(id);
      const key = enqueueSnackbar(message, {
        autoHideDuration: 8000,
        preventDuplicate: false,
        action: (key) => (
          <Button
            onClick={() => {
              if (notices.current.get(id) === key) {
                dismiss(id);
                undo();
              }
            }}
          >
            {t("tasks.undo")}
          </Button>
        ),
        onExited: (_, key) => {
          if (notices.current.get(id) === key) {
            notices.current.delete(id);
          }
        },
      });
      notices.current.set(id, key);
    },
    [dismiss, enqueueSnackbar, t],
  );

  return { dismiss, show };
}
