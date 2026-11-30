import { Alert, Button } from "@mui/material";
import { useTranslation } from "react-i18next";
import { apiErrorMessage } from "../../shared/apiErrorMessage";
import { taskListNotice } from "./taskWorkspaceStyles";

export default function TaskLoadError({
  error,
  title,
  retry,
}: {
  error: Error;
  title?: string;
  retry: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Alert
      severity="error"
      sx={taskListNotice}
      action={
        <Button color="inherit" onClick={retry}>
          {t("common.retry")}
        </Button>
      }
    >
      <span>{title ?? t("tasks.loadError")}</span> {apiErrorMessage(error, t)}
    </Alert>
  );
}
