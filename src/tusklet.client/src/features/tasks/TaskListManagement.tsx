import MoreHorizRounded from "@mui/icons-material/MoreHorizRounded";
import { Dialog, DialogTitle, IconButton } from "@mui/material";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useId, useState, type ReactNode } from "react";
import { useHotkeys } from "react-hotkeys-hook";
import { useTranslation } from "react-i18next";
import useRowActionsMenu from "../../shared/useRowActionsMenu";
import { useUserPreferences } from "../accounts/userPreferences";
import DeleteTaskListDialog from "./DeleteTaskListDialog";
import { removeMember } from "./listSharingApi";
import ListSharingDialog from "./ListSharingDialog";
import TaskListActionsMenu from "./TaskListActionsMenu";
import { refreshTaskWorkspace } from "./taskCache";
import { setTaskListAppearance } from "./taskListAppearanceApi";
import TaskListIconDialog from "./TaskListIconDialog";
import type { TaskListIcon } from "./taskListIcons";
import TaskListNameForm from "./TaskListNameForm";
import {
  createTaskList,
  deleteTaskList,
  renameTaskList,
  taskListsKey,
  type TaskList,
} from "./tasksApi";
import useTaskRequest from "./useTaskRequest";

type ListDialog = { kind: "appearance" | "sharing" | "delete"; listId: string };

function findListActionRow(target: EventTarget | null) {
  if (target instanceof Element) {
    const element = target.closest<HTMLElement>("[data-list-action-id]");
    const id = element?.dataset.listActionId;
    if (element && id) {
      return { id, element };
    }
  }
  return undefined;
}

export default function TaskListManagement({
  ownerId,
  requestToken,
  lists,
  creating,
  setCreating,
  children,
}: {
  ownerId: string;
  requestToken: string;
  lists: TaskList[];
  creating: boolean;
  setCreating: (value: boolean) => void;
  children: (management: {
    add: () => void;
    actionsFor: (list: TaskList) => ReactNode;
    saving: boolean;
    actionsRoot: (node: HTMLElement | null) => void;
    editingId: string | null;
    rename: (list: TaskList) => void;
    cancelRename: () => void;
    saveName: (id: string, name: string) => void;
  }) => ReactNode;
}) {
  const { t } = useTranslation();
  const { preferences, changePreference } = useUserPreferences();
  const menuId = useId();
  const client = useQueryClient();
  const request = useTaskRequest(requestToken);
  const [root, setRoot] = useState<HTMLElement | null>(null);
  const contextMenu = useRowActionsMenu(root, findListActionRow);
  const [menu, setMenu] = useState<{
    anchor: HTMLElement;
    listId: string;
  } | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<ListDialog | null>(null);
  const listsKey = [...taskListsKey, ownerId];
  const dialogList = lists.find((list) => list.id === dialog?.listId);
  const menuList = lists.find(
    (list) => list.id === (menu?.listId ?? contextMenu.target?.id),
  );

  function closeDialog(kind: ListDialog["kind"], listId: string) {
    setDialog((current) =>
      current?.kind === kind && current.listId === listId ? null : current,
    );
  }

  function add() {
    setCreating(true);
  }

  useHotkeys("ctrl+shift+n", add, {
    enableOnFormTags: true,
    preventDefault: true,
    ignoreEventWhen: (event) => {
      const overlay =
        event.target instanceof Element
          ? event.target.closest(
              '[role="dialog"], [role="menu"], [role="listbox"]',
            )
          : null;
      return (
        event.repeat ||
        event.defaultPrevented ||
        event.isComposing ||
        (overlay !== null && !overlay.contains(root))
      );
    },
  });

  function refreshLists() {
    return client.invalidateQueries({ queryKey: listsKey });
  }

  const save = useMutation({
    meta: { errorTitle: "taskLists.saveError" },
    mutationFn: async ({ id, name }: { id?: string; name: string }) => {
      if (id) {
        await renameTaskList(id, name, request());
      } else {
        await createTaskList(name, request());
      }
    },
    onSuccess: async (_, { id, name }) => {
      if (id) {
        client.setQueryData<TaskList[]>(listsKey, (current) =>
          current?.map((list) => (list.id === id ? { ...list, name } : list)),
        );
        setEditingId((previous) => (previous === id ? null : previous));
      } else {
        setCreating(false);
      }
      await refreshLists();
    },
  });
  const changeIcon = useMutation({
    meta: { errorTitle: "taskLists.saveIconError" },
    mutationFn: ({ id, icon }: { id: string; icon: TaskListIcon | null }) =>
      setTaskListAppearance(id, { field: "icon", value: icon }, request()),
    onSuccess: async (_, { id }) => {
      closeDialog("appearance", id);
      await refreshLists();
    },
  });
  const changeColor = useMutation({
    meta: { errorTitle: "taskLists.saveColorError" },
    mutationFn: ({
      id,
      color,
    }: {
      id: string;
      color: number | null;
      customColor?: string;
    }) =>
      setTaskListAppearance(id, { field: "color", value: color }, request()),
    onSuccess: async (_, { customColor }) => {
      if (
        customColor !== undefined &&
        customColor !== preferences.lastTaskListColor
      ) {
        await changePreference({
          key: "lastTaskListColor",
          value: customColor,
        });
      }
      await refreshLists();
    },
  });
  const remove = useMutation({
    meta: { errorTitle: "taskLists.deleteError" },
    mutationFn: ({ id, destination }: { id: string; destination: string }) =>
      deleteTaskList(id, destination, request()),
    onSuccess: (_, { id }) => {
      closeDialog("delete", id);
      return refreshTaskWorkspace(client, ownerId, true);
    },
    onError: refreshLists,
  });

  const leave = useMutation({
    meta: { errorTitle: "sharing.leave" },
    mutationFn: (id: string) => removeMember(id, ownerId, request()),
    onSuccess: () => refreshTaskWorkspace(client, ownerId, true),
  });

  function rename(list: TaskList) {
    if (!list.isMember && !save.isPending) {
      setEditingId(list.id);
    }
  }

  function actionsFor(list: TaskList) {
    return (
      <IconButton
        size="small"
        aria-label={t("taskLists.actions", { name: list.name })}
        aria-haspopup="menu"
        aria-controls={menuList?.id === list.id ? menuId : undefined}
        aria-expanded={menuList?.id === list.id}
        disabled={save.isPending || remove.isPending || leave.isPending}
        onClick={(event) =>
          setMenu({ anchor: event.currentTarget, listId: list.id })
        }
      >
        <MoreHorizRounded fontSize="small" />
      </IconButton>
    );
  }

  return (
    <>
      {children({
        add,
        actionsFor,
        saving: save.isPending,
        actionsRoot: setRoot,
        editingId,
        rename,
        cancelRename: () => setEditingId(null),
        saveName: (id, name) => save.mutate({ id, name }),
      })}
      {creating && (
        <Dialog
          open
          fullWidth
          maxWidth="xs"
          aria-labelledby={`${menuId}-edit`}
          onClose={save.isPending ? undefined : () => setCreating(false)}
        >
          <DialogTitle id={`${menuId}-edit`}>{t("taskLists.add")}</DialogTitle>
          <TaskListNameForm
            saving={save.isPending}
            onCancel={() => setCreating(false)}
            onSave={(name) => save.mutate({ name })}
          />
        </Dialog>
      )}
      {menuList && (
        <TaskListActionsMenu
          key={menuList.id}
          id={menuId}
          anchor={menu?.anchor}
          position={menu ? undefined : contextMenu.target?.position}
          list={menuList}
          onClose={() => {
            setMenu(null);
            contextMenu.close();
          }}
          onLeave={(list) => leave.mutate(list.id)}
          onShare={(list) => setDialog({ kind: "sharing", listId: list.id })}
          onRename={rename}
          onIcon={(list) => setDialog({ kind: "appearance", listId: list.id })}
          onDelete={(list) => setDialog({ kind: "delete", listId: list.id })}
        />
      )}
      {dialog?.kind === "appearance" && dialogList && (
        <TaskListIconDialog
          key={dialogList.id}
          selected={dialogList.icon}
          color={dialogList.color}
          lastCustomColor={preferences.lastTaskListColor}
          saving={changeIcon.isPending || changeColor.isPending}
          onSelect={(icon) => {
            if (icon === dialogList.icon) {
              closeDialog("appearance", dialogList.id);
            } else {
              changeIcon.mutate({ id: dialogList.id, icon });
            }
          }}
          onColor={(color, customColor, onSaved) =>
            changeColor.mutate(
              { id: dialogList.id, color, customColor },
              { onSuccess: onSaved },
            )
          }
          onClose={() => closeDialog("appearance", dialogList.id)}
        />
      )}
      {dialog?.kind === "sharing" && dialogList && !dialogList.isMember && (
        <ListSharingDialog
          key={dialogList.id}
          list={dialogList}
          userId={ownerId}
          requestToken={requestToken}
          onClose={() => closeDialog("sharing", dialogList.id)}
        />
      )}
      {dialog?.kind === "delete" && dialogList && (
        <DeleteTaskListDialog
          key={dialogList.id}
          list={dialogList}
          destinations={lists.filter(
            (list) => list.id !== dialogList.id && !list.isMember,
          )}
          saving={remove.isPending}
          onCancel={() => closeDialog("delete", dialogList.id)}
          onDelete={(destination) =>
            remove.mutate({ id: dialogList.id, destination })
          }
        />
      )}
    </>
  );
}
