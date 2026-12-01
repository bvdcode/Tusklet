import { Alert, Button, Paper, Stack, Typography } from "@mui/material";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams } from "react-router-dom";
import { ApiError } from "../../shared/apiRequest";
import { pageScrollSurface } from "../../shared/pageLayout";
import PageProgress from "../../shared/PageProgress";
import { acceptInvitation, previewInvitation } from "./listSharingApi";
import { tasksPath } from "./taskRoutes";
import TaskLoadError from "./TaskLoadError";
import { taskItemsKey, taskListsKey } from "./tasksApi";
import useTaskRequest from "./useTaskRequest";

export default function ListInvitationPage({
  userId,
  requestToken,
}: {
  userId: string;
  requestToken: string;
}) {
  const { token = "" } = useParams();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const client = useQueryClient();
  const request = useTaskRequest(requestToken);
  const invite = useQuery({
    queryKey: ["list-invitation", userId, token],
    queryFn: ({ signal }) => previewInvitation(token, signal),
    retry: false,
  });
  const openList = (id: string) =>
    navigate(`${tasksPath}?list=${encodeURIComponent(id)}`, { replace: true });
  const join = useMutation({
    mutationFn: () => acceptInvitation(token, request()),
    onSuccess: async ({ listId }) => {
      await Promise.all(
        [taskListsKey, taskItemsKey].map((queryKey) =>
          client.invalidateQueries({ queryKey: [...queryKey, userId] }),
        ),
      );
      await openList(listId);
    },
  });

  const error = join.error ?? invite.error;
  if (error instanceof ApiError && error.status === 404) {
    return (
      <Alert
        severity="info"
        action={
          <Button
            color="inherit"
            onClick={() => void navigate(tasksPath, { replace: true })}
          >
            {t("taskLists.title")}
          </Button>
        }
      >
        {t("sharing.unavailable")}
      </Alert>
    );
  }
  if (error) {
    return (
      <TaskLoadError
        error={error}
        title={t("sharing.invitation")}
        retry={() => {
          join.reset();
          void invite.refetch();
        }}
      />
    );
  }
  if (!invite.data) {
    return <PageProgress />;
  }
  const { id, name, owner, joined } = invite.data;
  return (
    <Stack sx={(theme) => ({ ...pageScrollSurface(theme), flex: 1 })}>
      <Paper
        variant="outlined"
        sx={{ p: 2, m: "auto", width: "100%", maxWidth: "sm" }}
      >
        <Stack
          direction={{ xs: "column", sm: "row" }}
          spacing={2}
          sx={{ alignItems: { sm: "center" }, justifyContent: "space-between" }}
        >
          <Stack sx={{ minWidth: 0, overflowWrap: "anywhere" }}>
            <Typography variant="h6" component="h1">
              {name}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {t("sharing.owner", { name: owner })}
            </Typography>
          </Stack>
          <Button
            variant="contained"
            loading={join.isPending}
            sx={{ flexShrink: 0 }}
            onClick={() => (joined ? void openList(id) : join.mutate())}
          >
            {t(joined ? "sharing.open" : "sharing.join")}
          </Button>
        </Stack>
      </Paper>
    </Stack>
  );
}
