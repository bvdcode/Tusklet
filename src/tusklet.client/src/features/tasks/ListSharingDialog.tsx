import CloseRounded from "@mui/icons-material/CloseRounded";
import ContentCopyRounded from "@mui/icons-material/ContentCopyRounded";
import PersonRemoveOutlined from "@mui/icons-material/PersonRemoveOutlined";
import {
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
  IconButton,
  List,
  ListItem,
  ListItemText,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSnackbar } from "notistack";
import { useTranslation } from "react-i18next";
import PageProgress from "../../shared/PageProgress";
import {
  createInvitation,
  readSharing,
  removeMember,
  revokeInvitations,
} from "./listSharingApi";
import TaskLoadError from "./TaskLoadError";
import { taskListsKey, type TaskList } from "./tasksApi";
import useTaskRequest from "./useTaskRequest";

export default function ListSharingDialog({
  list,
  userId,
  requestToken,
  leaving,
  onLeave,
  onClose,
}: {
  list: TaskList;
  userId: string;
  requestToken: string;
  leaving: boolean;
  onLeave: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const request = useTaskRequest(requestToken);
  const { enqueueSnackbar } = useSnackbar();
  const listsKey = [...taskListsKey, userId];
  const sharing = useQuery({
    queryKey: [...listsKey, list.id, "sharing"],
    queryFn: ({ signal }) => readSharing(list.id, signal),
    enabled: !list.isMember,
  });
  const refresh = () => client.invalidateQueries({ queryKey: listsKey });
  const meta = { errorTitle: "sharing.title" };
  const create = useMutation({
    meta,
    mutationFn: () => createInvitation(list.id, request()),
    onSuccess: refresh,
  });
  const revoke = useMutation({
    meta,
    mutationFn: () => revokeInvitations(list.id, request()),
    onSuccess: refresh,
  });
  const remove = useMutation({
    meta,
    mutationFn: (id: string) => removeMember(list.id, id, request()),
    onSuccess: refresh,
  });
  const link =
    create.data && sharing.data?.pendingInvitations.includes(create.data.id)
      ? new URL(`/invite/${create.data.token}`, window.location.origin).href
      : "";
  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      enqueueSnackbar(t("sharing.copied"), { variant: "success" });
    } catch {
      document.getElementById("list-invitation-link")?.focus();
    }
  }
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle
        aria-label={list.name}
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 1,
        }}
      >
        <Typography
          component="span"
          variant="inherit"
          sx={{ overflowWrap: "anywhere" }}
        >
          {list.name}
        </Typography>
        <IconButton aria-label={t("common.close")} onClick={onClose}>
          <CloseRounded />
        </IconButton>
      </DialogTitle>
      <DialogContent>
        {list.isMember && (
          <Button fullWidth color="error" loading={leaving} onClick={onLeave}>
            {t("sharing.leave")}
          </Button>
        )}
        {!list.isMember && sharing.isLoadingError && (
          <TaskLoadError
            error={sharing.error}
            title={t("sharing.title")}
            retry={() => void sharing.refetch()}
          />
        )}
        {sharing.isLoading && <PageProgress />}
        {!list.isMember && sharing.data && (
          <Stack spacing={1.5}>
            {sharing.data.members.length > 0 && (
              <List dense disablePadding aria-label={t("sharing.title")}>
                {sharing.data.members.map((member) => (
                  <ListItem
                    key={member.id}
                    disableGutters
                    secondaryAction={
                      <IconButton
                        aria-label={t("sharing.remove", {
                          name: member.username,
                        })}
                        disabled={remove.isPending}
                        onClick={() => remove.mutate(member.id)}
                      >
                        <PersonRemoveOutlined fontSize="small" />
                      </IconButton>
                    }
                  >
                    <ListItemText
                      primary={member.username}
                      sx={{ overflowWrap: "anywhere" }}
                    />
                  </ListItem>
                ))}
              </List>
            )}
            {link && (
              <Stack
                direction="row"
                spacing={0.5}
                sx={{ alignItems: "center", pt: 1 }}
              >
                <TextField
                  id="list-invitation-link"
                  label={t("sharing.invitation")}
                  size="small"
                  fullWidth
                  value={link}
                  slotProps={{
                    input: { readOnly: true },
                    htmlInput: { dir: "ltr" },
                  }}
                  onFocus={(event) => event.target.select()}
                />
                <IconButton
                  aria-label={t("sharing.copy")}
                  onClick={() => void copy()}
                >
                  <ContentCopyRounded fontSize="small" />
                </IconButton>
              </Stack>
            )}
            <Stack
              direction={{ xs: "column", sm: "row" }}
              spacing={1}
              sx={{
                justifyContent: "space-between",
                alignItems: { sm: "center" },
              }}
            >
              {sharing.data.pendingInvitations.length > 0 && (
                <Button
                  color="error"
                  loading={revoke.isPending}
                  disabled={create.isPending}
                  onClick={() => revoke.mutate()}
                >
                  {t("sharing.revoke")}
                </Button>
              )}
              <Button
                variant="contained"
                loading={create.isPending}
                disabled={revoke.isPending}
                onClick={() => create.mutate()}
                sx={{ marginInlineStart: { sm: "auto" } }}
              >
                {t("sharing.create")}
              </Button>
            </Stack>
          </Stack>
        )}
      </DialogContent>
    </Dialog>
  );
}
