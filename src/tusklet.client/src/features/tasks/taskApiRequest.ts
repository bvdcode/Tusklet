import { fetchApi } from "../../shared/apiRequest";

export type TaskRequest = {
  requestToken: string;
  connectionId: string | null;
};

type MutationMethod = "DELETE" | "PATCH" | "POST" | "PUT";
type MutationBody = object | FormData;

export function mutationHeaders(request: TaskRequest, json = false) {
  return {
    "X-CSRF-Token": request.requestToken,
    ...(request.connectionId && {
      "X-Tusklet-Connection-Id": request.connectionId,
    }),
    ...(json && { "Content-Type": "application/json" }),
  };
}

export async function mutationRequest(
  path: string,
  method: MutationMethod,
  request: TaskRequest,
  body?: MutationBody,
): Promise<Response> {
  const options: RequestInit = {
    method,
    headers: mutationHeaders(
      request,
      body !== undefined && !(body instanceof FormData),
    ),
  };
  if (body !== undefined) {
    options.body = body instanceof FormData ? body : JSON.stringify(body);
  }
  return fetchApi(path, options);
}

export async function mutationJson<T>(
  path: string,
  method: MutationMethod,
  request: TaskRequest,
  body: object,
): Promise<T> {
  return (await mutationRequest(path, method, request, body)).json();
}
