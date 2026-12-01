import MoreHorizRounded from "@mui/icons-material/MoreHorizRounded";
import { Dialog, DialogTitle, IconButton } from "@mui/material";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useId, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import DeleteTaskListDialog from "./DeleteTaskListDialog";
import { removeMember } from "./listSharingApi";
import ListSharingDialog from "./ListSharingDialog";
import TaskListActionsMenu from "./TaskListActionsMenu";
import TaskListNameForm from "./TaskListNameForm";
import {
  createTaskList,
  deleteTaskList,
  renameTaskList,
  taskItemsKey,
  taskListsKey,
  type TaskList,
} from "./tasksApi";
import useTaskRequest from "./useTaskRequest";

export default function TaskListManagement({
  ownerId,
  requestToken,
  lists,
  editInDialog = false,
  children,
}: {
  ownerId: string;
  requestToken: string;
  lists: TaskList[] | undefined;
  editInDialog?: boolean;
  children: (management: {
    add: () => void;
    actionsFor: (list: TaskList) => ReactNode;
    nameForm: ReactNode;
    saving: boolean;
  }) => ReactNode;
}) {
  const { t } = useTranslation();
  const menuId = useId();
  const client = useQueryClient();
  const request = useTaskRequest(requestToken);
  const [menu, setMenu] = useState<{
    anchor: HTMLElement;
    list: TaskList;
  } | null>(null);
  const [editing, setEditing] = useState<{ list: TaskList | null } | null>(
    null,
  );
  const [sharingId, setSharingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const listsKey = [...taskListsKey, ownerId];
  const sharing = lists?.find(
    (list) => list.id === sharingId && !list.isMember,
  );
  const deleting = lists?.find((list) => list.id === deletingId);
  function refreshLists() {
    return client.invalidateQueries({ queryKey: listsKey });
  }

  const save = useMutation({
    meta: { errorTitle: "taskLists.saveError" },
    mutationFn: async ({
      list,
      name,
    }: {
      list: TaskList | null;
      name: string;
    }) => {
      if (list) {
        await renameTaskList(list.id, name, request());
      } else {
        await createTaskList(name, request());
      }
    },
    onSuccess: async () => {
      setEditing(null);
      await refreshLists();
    },
  });
  const remove = useMutation({
    meta: { errorTitle: "taskLists.deleteError" },
    mutationFn: ({ id, destination }: { id: string; destination: string }) =>
      deleteTaskList(id, destination, request()),
    onSuccess: async () => {
      setDeletingId(null);
      await Promise.all([
        refreshLists(),
        client.invalidateQueries({ queryKey: [...taskItemsKey, ownerId] }),
      ]);
    },
    onError: refreshLists,
  });

  const leave = useMutation({
    meta: { errorTitle: "sharing.leave" },
    mutationFn: (id: string) => removeMember(id, ownerId, request()),
    onSuccess: async () => {
      await Promise.all([
        refreshLists(),
        client.invalidateQueries({ queryKey: [...taskItemsKey, ownerId] }),
      ]);
    },
  });

  const nameForm = editing && (
    <TaskListNameForm
      key={editing.list?.id ?? "new"}
      initialName={editing.list?.name ?? ""}
      creating={editing.list === null}
      saving={save.isPending}
      onCancel={() => setEditing(null)}
      onSave={(name) => save.mutate({ list: editing.list, name })}
    />
  );

  function actionsFor(list: TaskList) {
    const name = list.isInbox ? t("tasks.inbox") : list.name;
    return (
      !list.isInbox && (
        <IconButton
          size="small"
          aria-label={t("taskLists.actions", { name })}
          aria-haspopup="menu"
          aria-controls={menu?.list.id === list.id ? menuId : undefined}
          aria-expanded={menu?.list.id === list.id}
          disabled={save.isPending || remove.isPending || leave.isPending}
          onClick={(event) => setMenu({ anchor: event.currentTarget, list })}
        >
          <MoreHorizRounded fontSize="small" />
        </IconButton>
      )
    );
  }

  return (
    <>
      {children({
        add: () => setEditing({ list: null }),
        actionsFor,
        nameForm: editInDialog ? null : nameForm,
        saving: save.isPending,
      })}
      {editInDialog && editing && (
        <Dialog
          open
          fullWidth
          maxWidth="xs"
          aria-labelledby={`${menuId}-edit`}
          onClose={save.isPending ? undefined : () => setEditing(null)}
        >
          <DialogTitle id={`${menuId}-edit`}>
            {editing.list ? t("taskLists.rename") : t("taskLists.add")}
          </DialogTitle>
          {nameForm}
        </Dialog>
      )}
      {menu && (
        <TaskListActionsMenu
          id={menuId}
          anchor={menu.anchor}
          list={menu.list}
          onClose={() => setMenu(null)}
          onLeave={(list) => leave.mutate(list.id)}
          onShare={(list) => setSharingId(list.id)}
          onRename={(list) => setEditing({ list })}
          onDelete={(list) => setDeletingId(list.id)}
        />
      )}
      {sharing && (
        <ListSharingDialog
          key={sharing.id}
          list={sharing}
          userId={ownerId}
          requestToken={requestToken}
          onClose={() => setSharingId(null)}
        />
      )}
      {deleting && lists && (
        <DeleteTaskListDialog
          key={deleting.id}
          list={deleting}
          destinations={lists.filter(
            (list) => list.id !== deleting.id && !list.isMember,
          )}
          saving={remove.isPending}
          onCancel={() => setDeletingId(null)}
          onDelete={(destination) =>
            remove.mutate({ id: deleting.id, destination })
          }
        />
      )}
    </>
  );
}
