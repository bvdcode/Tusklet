import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import TaskRealtimeProvider from "./TaskRealtimeProvider";
import { taskCollectionKey } from "./taskCache";
import { taskItemsKey, taskListsKey } from "./tasksApi";

const connection = vi.hoisted(() => ({
  connectionId: "local-connection",
  start: vi.fn(async () => {}),
  stop: vi.fn(async () => {}),
  on: vi.fn<
    (
      method: string,
      listener: (
        listsChanged: boolean,
        origin: string | null,
        taskId?: string,
      ) => void | Promise<void>,
    ) => void
  >(),
  onreconnected: vi.fn<(listener: () => void) => void>(),
  onclose: vi.fn(),
}));

vi.mock("@microsoft/signalr", () => ({
  HubConnectionBuilder: class {
    withUrl() {
      return this;
    }
    withAutomaticReconnect() {
      return this;
    }
    configureLogging() {
      return this;
    }
    build() {
      return connection;
    }
  },
  HttpTransportType: { WebSockets: 1 },
  LogLevel: { None: 6 },
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

test("applies due date removals without a browser origin to the open list", async () => {
  const client = new QueryClient();
  const task = { id: "one", listId: "market", dueDate: null };
  const key = taskCollectionKey("owner", task.listId);
  client.setQueryData(key, [{ ...task, dueDate: "2027-04-05" }]);
  const fetch = vi.fn().mockResolvedValue(Response.json([task]));
  vi.stubGlobal("fetch", fetch);
  render(
    <QueryClientProvider client={client}>
      <TaskRealtimeProvider ownerId="owner">{null}</TaskRealtimeProvider>
    </QueryClientProvider>,
  );
  const [, changed] = connection.on.mock.calls[0];
  await act(() => changed(false, null, task.id));
  expect(client.getQueryData(key)).toEqual([task]);
  expect(fetch).toHaveBeenCalledExactlyOnceWith(
    "/api/tasks?taskId=one",
    expect.anything(),
  );
});

test("refreshes counts and only the affected task after a peer completes it", async () => {
  const client = new QueryClient();
  const lists = [...taskListsKey, "owner"];
  const key = taskCollectionKey("owner", "market");
  const task = { id: "one", listId: "market", isCompleted: true };
  client.setQueryData(lists, [{ id: "market", openTaskCount: 1 }]);
  client.setQueryData(key, [{ ...task, isCompleted: false }]);
  const fetch = vi.fn().mockResolvedValue(Response.json([task]));
  vi.stubGlobal("fetch", fetch);
  render(
    <QueryClientProvider client={client}>
      <TaskRealtimeProvider ownerId="owner">{null}</TaskRealtimeProvider>
    </QueryClientProvider>,
  );
  const [, changed] = connection.on.mock.calls[0];
  await act(() => changed(true, "peer", task.id));
  expect(client.getQueryState(lists)?.isInvalidated).toBe(true);
  expect(client.getQueryState(key)?.isInvalidated).toBe(false);
  expect(client.getQueryData(key)).toEqual([task]);
  expect(fetch).toHaveBeenCalledExactlyOnceWith(
    "/api/tasks?taskId=one",
    expect.anything(),
  );
});

test("replaces an initial read that started before reconnecting", async () => {
  const client = new QueryClient();
  const load = vi
    .fn<() => Promise<string>>()
    .mockReturnValueOnce(new Promise(() => {}))
    .mockResolvedValueOnce("Current");
  function Items() {
    return useQuery({ queryKey: taskCollectionKey("owner"), queryFn: load })
      .data;
  }
  render(
    <QueryClientProvider client={client}>
      <TaskRealtimeProvider ownerId="owner">
        <Items />
      </TaskRealtimeProvider>
    </QueryClientProvider>,
  );
  expect(load).toHaveBeenCalledOnce();
  act(connection.onreconnected.mock.calls[0][0]);
  expect(await screen.findByText("Current")).toBeTruthy();
  expect(load).toHaveBeenCalledTimes(2);
});

test("refreshes the owner's caches for peer changes and reconnects", async () => {
  const queryClient = new QueryClient();
  const invalidate = vi.spyOn(queryClient, "invalidateQueries");
  const { unmount } = render(
    <QueryClientProvider client={queryClient}>
      <TaskRealtimeProvider ownerId="owner">{null}</TaskRealtimeProvider>
    </QueryClientProvider>,
  );
  const [method, workspaceChanged] = connection.on.mock.calls[0];
  const [reconnected] = connection.onreconnected.mock.calls[0];
  expect(method).toBe("WorkspaceChanged");
  expect(connection.start).toHaveBeenCalledOnce();
  act(() => workspaceChanged(true, "local-connection"));
  expect(invalidate).not.toHaveBeenCalled();

  act(() => workspaceChanged(false, "other-connection"));
  const items = { queryKey: [...taskItemsKey, "owner"] };
  const lists = { queryKey: [...taskListsKey, "owner"] };
  expect(invalidate.mock.calls).toEqual([[items]]);
  invalidate.mockClear();

  act(() => workspaceChanged(true, null));
  expect(invalidate.mock.calls).toEqual([[items], [lists]]);
  invalidate.mockClear();

  act(reconnected);
  expect(invalidate.mock.calls).toEqual([[items], [lists]]);
  invalidate.mockClear();

  unmount();
  expect(connection.stop).toHaveBeenCalledOnce();
  act(reconnected);
  expect(invalidate).not.toHaveBeenCalled();
});
