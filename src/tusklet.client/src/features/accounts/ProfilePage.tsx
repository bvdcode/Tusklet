import CheckCircleOutlined from "@mui/icons-material/CheckCircleOutlined";
import {
  Avatar,
  Button,
  Divider,
  Paper,
  Stack,
  Typography,
} from "@mui/material";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { settingsPageSurface } from "../../shared/pageLayout";
import LanguageSettings from "./LanguageSettings";
import OpenIdButton from "./OpenIdButton";
import TaskImportSettings from "./TaskImportSettings";
import TimeZoneSettings from "./TimeZoneSettings";
import ThemeSettings from "./ThemeSettings";
import {
  changeAccount,
  type SessionStatus,
  type SessionUser,
  sessionKey,
} from "./accountsApi";
import type { PushPermission } from "./useAccountPush";

type Props = {
  session: SessionStatus;
  user: SessionUser;
  pushPermission: PushPermission;
};

const notificationStatus = {
  default: "profile.pushUndecided",
  denied: "profile.pushDenied",
  granted: "profile.pushGranted",
  unsupported: "profile.pushUnsupported",
} as const;

export default function ProfilePage({ session, user, pushPermission }: Props) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const appearanceId = useId();
  const remindersId = useId();
  const securityId = useId();
  const importId = useId();
  const [redirecting, setRedirecting] = useState(false);

  const unlink = useMutation({
    meta: { errorTitle: "auth.unlinkError" },
    mutationFn: () =>
      changeAccount("/api/auth/openid/link", session.requestToken, "DELETE"),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: sessionKey }),
  });

  return (
    <Paper variant="outlined" sx={settingsPageSurface}>
      <Stack spacing={3}>
        <Stack
          direction="row"
          sx={{ alignItems: "center", justifyContent: "space-between", gap: 2 }}
        >
          <Stack
            direction="row"
            sx={{ alignItems: "center", gap: 1.5, minWidth: 0 }}
          >
            <Avatar
              src={user.pictureUrl ?? undefined}
              slotProps={{ img: { alt: "", referrerPolicy: "no-referrer" } }}
              sx={{ width: 54, height: 54, fontSize: "1.3rem", flexShrink: 0 }}
              aria-hidden="true"
            >
              {Array.from(user.username)[0]?.toLocaleUpperCase()}
            </Avatar>
            <Typography
              component="h1"
              variant="h6"
              sx={{ overflowWrap: "anywhere" }}
            >
              {user.username}
            </Typography>
          </Stack>
          {user.isAdmin && (
            <Typography variant="body2" color="text.secondary">
              {t("auth.adminRole")}
            </Typography>
          )}
        </Stack>
        <Divider />
        <Stack component="section" aria-labelledby={appearanceId} spacing={1.5}>
          <Typography component="h2" variant="h6" id={appearanceId}>
            {t("profile.appearance")}
          </Typography>
          <ThemeSettings />
          <LanguageSettings />
          <TimeZoneSettings />
        </Stack>
        <Divider />
        <Stack component="section" aria-labelledby={remindersId} spacing={1.5}>
          <Typography component="h2" variant="h6" id={remindersId}>
            {t("profile.reminders")}
          </Typography>
          <Stack
            direction={{ xs: "column", sm: "row" }}
            sx={{ justifyContent: "space-between", gap: { xs: 0.5, sm: 1.5 } }}
          >
            <Typography>{t("profile.deviceNotifications")}</Typography>
            <Typography
              color={
                pushPermission === "granted" ? "success.main" : "text.secondary"
              }
              sx={{ textAlign: { sm: "end" } }}
            >
              {t(notificationStatus[pushPermission])}
            </Typography>
          </Stack>
        </Stack>
        <Divider />
        <Stack component="section" aria-labelledby={securityId} spacing={1.5}>
          <Typography component="h2" variant="h6" id={securityId}>
            {t("profile.security")}
          </Typography>
          <Stack
            direction={{ xs: "column", sm: "row" }}
            sx={{
              alignItems: { sm: "center" },
              justifyContent: "space-between",
              gap: 1.5,
            }}
          >
            <Stack spacing={0.5}>
              <Stack direction="row" sx={{ alignItems: "center", gap: 0.75 }}>
                <Typography>{t("auth.openId")}</Typography>
                {user.openIdLinked && (
                  <CheckCircleOutlined
                    color="success"
                    fontSize="small"
                    titleAccess={t("auth.linked")}
                  />
                )}
              </Stack>
              {!user.openIdLinked && (
                <Typography variant="body2" color="text.secondary">
                  {t(
                    session.openIdEnabled
                      ? "auth.notLinked"
                      : "auth.openIdDisabled",
                  )}
                </Typography>
              )}
            </Stack>
            {user.openIdLinked && (
              <Button
                variant="outlined"
                onClick={() => unlink.mutate()}
                loading={unlink.isPending}
              >
                {t("auth.unlinkOpenId")}
              </Button>
            )}
            {!user.openIdLinked && session.openIdEnabled && (
              <OpenIdButton
                action="link"
                requestToken={session.requestToken}
                redirecting={redirecting}
                setRedirecting={setRedirecting}
                disabled={false}
              />
            )}
          </Stack>
        </Stack>
        <Divider />
        <Stack component="section" aria-labelledby={importId} spacing={1.5}>
          <Typography component="h2" variant="h6" id={importId}>
            {t("profile.import")}
          </Typography>
          <TaskImportSettings requestToken={session.requestToken} />
        </Stack>
      </Stack>
    </Paper>
  );
}
