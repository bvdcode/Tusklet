import CheckCircleOutlined from "@mui/icons-material/CheckCircleOutlined";
import { FormControlLabel, Stack, Switch, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import type { PushPermission } from "./useAccountPush";
import { useUserPreferences } from "./userPreferences";

const notificationStatus = {
  default: "profile.pushUndecided",
  denied: "profile.pushDenied",
  granted: "profile.pushGranted",
  unsupported: "profile.pushUnsupported",
} as const;

const settings = [
  "sharedTaskAddedNotifications",
  "taskCompletedNotifications",
  "dueTodayReminders",
  "overdueReminders",
] as const;

export default function NotificationSettings({
  pushPermission,
}: {
  pushPermission: PushPermission;
}) {
  const { t } = useTranslation();
  const { preferences, changePreference } = useUserPreferences();

  return (
    <>
      <Stack
        direction={{ xs: "column", sm: "row" }}
        sx={{ justifyContent: "space-between", gap: { xs: 0.5, sm: 1.5 } }}
      >
        <Typography>{t("profile.deviceNotifications")}</Typography>
        <Stack direction="row" sx={{ alignItems: "center", gap: 0.75 }}>
          <Typography
            color={
              pushPermission === "granted" ? "text.primary" : "text.secondary"
            }
          >
            {t(notificationStatus[pushPermission])}
          </Typography>
          {pushPermission === "granted" && (
            <CheckCircleOutlined color="success" fontSize="small" />
          )}
        </Stack>
      </Stack>
      {settings.map((key) => (
        <FormControlLabel
          key={key}
          label={t(`profile.${key}`)}
          labelPlacement="start"
          sx={{ justifyContent: "space-between", m: 0, gap: 1.5 }}
          control={
            <Switch
              slotProps={{ input: { "aria-label": t(`profile.${key}`) } }}
              checked={preferences[key] === "on"}
              onChange={(_, checked) =>
                changePreference({ key, value: checked ? "on" : "off" })
              }
            />
          }
        />
      ))}
    </>
  );
}
