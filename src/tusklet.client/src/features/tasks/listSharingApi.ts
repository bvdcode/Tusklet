import { fetchApi } from "../../shared/apiRequest";
import { mutationHeaders, type TaskRequest } from "./tasksApi";

type Sharing = {
  members: { id: string; username: string }[];
  pendingInvitations: string[];
};

type Invitation = { id: string; name: string; owner: string; joined: boolean };

const listPath = (id: string) => `/api/tasks/lists/${id}`;
const invitationPath = (token: string) =>
  `/api/tasks/invitations/${encodeURIComponent(token)}`;

export async function readSharing(
  id: string,
  signal: AbortSignal,
): Promise<Sharing> {
  return (await fetchApi(`${listPath(id)}/sharing`, { signal })).json();
}

export async function createInvitation(
  id: string,
  request: TaskRequest,
): Promise<{ id: string; token: string }> {
  return (
    await fetchApi(`${listPath(id)}/invitations`, {
      method: "POST",
      headers: mutationHeaders(request),
    })
  ).json();
}

export async function revokeInvitations(id: string, request: TaskRequest) {
  await fetchApi(`${listPath(id)}/invitations`, {
    method: "DELETE",
    headers: mutationHeaders(request),
  });
}

export async function removeMember(
  id: string,
  userId: string,
  request: TaskRequest,
) {
  await fetchApi(`${listPath(id)}/members/${userId}`, {
    method: "DELETE",
    headers: mutationHeaders(request),
  });
}

export async function previewInvitation(
  token: string,
  signal: AbortSignal,
): Promise<Invitation> {
  return (await fetchApi(invitationPath(token), { signal })).json();
}

export async function acceptInvitation(
  token: string,
  request: TaskRequest,
): Promise<{ listId: string }> {
  return (
    await fetchApi(invitationPath(token), {
      method: "POST",
      headers: mutationHeaders(request),
    })
  ).json();
}
