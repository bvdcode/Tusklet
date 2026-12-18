import { Avatar, Divider, Paper, Stack, Typography } from "@mui/material";
import { useQuery } from "@tanstack/react-query";
import { useId } from "react";
import { useTranslation } from "react-i18next";
import { settingsPageSurface } from "../../shared/pageLayout";
import TaskLoadError from "../tasks/TaskLoadError";
import { isPersonalTaskList, taskListsQuery } from "../tasks/taskLists";
import PreferenceSelect from "./PreferenceSelect";
import { useUserPreferences } from "./userPreferences";
import LanguageSettings from "./LanguageSettings";
import McpSettings from "./McpSettings";
import NotificationSettings from "./NotificationSettings";
import SecuritySettings from "./SecuritySettings";
import TaskImportSettings from "./TaskImportSettings";
import TimeZoneSettings from "./TimeZoneSettings";
import ThemeSettings from "./ThemeSettings";
import type { SessionStatus, SessionUser } from "./accountsApi";
import type { PushPermission } from "./useAccountPush";

type Props = {
  session: SessionStatus;
  user: SessionUser;
  pushPermission: PushPermission;
};

export default function ProfilePage({ session, user, pushPermission }: Props) {
  const { t } = useTranslation();
  const { preferences, changePreference } = useUserPreferences();
  const lists = useQuery(taskListsQuery(user.id));
  const personalLists = lists.data?.filter(isPersonalTaskList) ?? [];
  const selected = personalLists.find(
    (list) => list.id === preferences.defaultTaskListId,
  );
  const appearanceId = useId();
  const tasksId = useId();
  const notificationsId = useId();
  const securityId = useId();
  const mcpId = useId();
  const importId = useId();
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
              noWrap
              title={user.username}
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
        {lists.isLoadingError && (
          <TaskLoadError
            error={lists.error}
            title={t("taskLists.loadError")}
            retry={lists.refetch}
          />
        )}
        {personalLists.length > 0 && (
          <>
            <Divider />
            <Stack component="section" aria-labelledby={tasksId} spacing={1.5}>
              <Typography component="h2" variant="h6" id={tasksId}>
                {t("tasks.title")}
              </Typography>
              <PreferenceSelect
                label={t("profile.defaultTaskList")}
                value={selected?.id ?? ""}
                options={[
                  { value: "", label: t("profile.auto") },
                  ...personalLists.map(({ id, name }) => ({
                    value: id,
                    label: name,
                  })),
                ]}
                onChange={(value) =>
                  changePreference({ key: "defaultTaskListId", value })
                }
              />
            </Stack>
          </>
        )}
        <Divider />
        <Stack
          component="section"
          aria-labelledby={notificationsId}
          spacing={1.5}
        >
          <Typography component="h2" variant="h6" id={notificationsId}>
            {t("profile.notifications")}
          </Typography>
          <NotificationSettings pushPermission={pushPermission} />
        </Stack>
        <Divider />
        <Stack component="section" aria-labelledby={securityId} spacing={1.5}>
          <Typography component="h2" variant="h6" id={securityId}>
            {t("profile.security")}
          </Typography>
          <SecuritySettings session={session} user={user} />
        </Stack>
        <Divider />
        <Stack component="section" aria-labelledby={mcpId} spacing={1.5}>
          <Typography component="h2" variant="h6" id={mcpId}>
            {t("mcp.title")}
          </Typography>
          <McpSettings userId={user.id} requestToken={session.requestToken} />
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
