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
import { setTaskListAppearance } from "./taskListAppearanceApi";
import TaskListColorDialog from "./TaskListColorDialog";
import TaskListIconDialog from "./TaskListIconDialog";
import type { TaskListIcon } from "./taskListIcons";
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
    actionsRoot: (node: HTMLElement | null) => void;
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
    list: TaskList;
  } | null>(null);
  const [editing, setEditing] = useState<{ list: TaskList | null } | null>(
    null,
  );
  const [iconListId, setIconListId] = useState<string | null>(null);
  const [colorListId, setColorListId] = useState<string | null>(null);
  const [sharingId, setSharingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const listsKey = [...taskListsKey, ownerId];
  const sharing = lists?.find(
    (list) => list.id === sharingId && !list.isMember,
  );
  const iconList = lists?.find((list) => list.id === iconListId);
  const colorList = lists?.find((list) => list.id === colorListId);
  const deleting = lists?.find((list) => list.id === deletingId);
  const menuList =
    menu?.list ?? lists?.find((list) => list.id === contextMenu.target?.id);

  function add() {
    setEditing({ list: null });
  }

  useHotkeys("ctrl+shift+n", add, {
    enabled: editInDialog,
    enableOnFormTags: true,
    preventDefault: true,
    ignoreEventWhen: (event) =>
      event.repeat ||
      event.defaultPrevented ||
      event.isComposing ||
      (event.target instanceof Element &&
        event.target.closest(
          '[role="dialog"], [role="menu"], [role="listbox"]',
        ) !== null),
  });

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
  const changeIcon = useMutation({
    meta: { errorTitle: "taskLists.saveIconError" },
    mutationFn: ({ id, icon }: { id: string; icon: TaskListIcon | null }) =>
      setTaskListAppearance(id, { field: "icon", value: icon }, request()),
    onSuccess: async () => {
      setIconListId(null);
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
        changePreference({ key: "lastTaskListColor", value: customColor });
      }
      setColorListId(null);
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
          aria-controls={menuList?.id === list.id ? menuId : undefined}
          aria-expanded={menuList?.id === list.id}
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
        add,
        actionsFor,
        nameForm: editInDialog ? null : nameForm,
        saving: save.isPending,
        actionsRoot: setRoot,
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
      {menuList && (
        <TaskListActionsMenu
          id={menuId}
          anchor={menu?.anchor}
          position={menu ? undefined : contextMenu.target?.position}
          list={menuList}
          onClose={() => {
            setMenu(null);
            contextMenu.close();
          }}
          onLeave={(list) => leave.mutate(list.id)}
          onShare={(list) => setSharingId(list.id)}
          onRename={(list) => setEditing({ list })}
          onIcon={(list) => setIconListId(list.id)}
          onColor={(list) => setColorListId(list.id)}
          onDelete={(list) => setDeletingId(list.id)}
        />
      )}
      {iconList && (
        <TaskListIconDialog
          key={iconList.id}
          selected={iconList.icon}
          saving={changeIcon.isPending}
          onSelect={(icon) => {
            if (icon === iconList.icon) {
              setIconListId(null);
              return;
            }
            changeIcon.mutate({ id: iconList.id, icon });
          }}
          onClose={() => setIconListId(null)}
        />
      )}
      {colorList && (
        <TaskListColorDialog
          key={colorList.id}
          selected={colorList.color}
          lastCustomColor={preferences.lastTaskListColor}
          saving={changeColor.isPending}
          onSelect={(color, customColor) =>
            changeColor.mutate({ id: colorList.id, color, customColor })
          }
          onClose={() => setColorListId(null)}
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
