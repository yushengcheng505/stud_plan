import { ApiError } from "./api-error";
import { SessionExpiredError } from "./auth-api";

export type Group = { id: string; name: string; inviteCode?: string; studentCount?: number };

async function request(path: string, init?: RequestInit) {
  const response = await fetch(`/api/groups${path}`, { ...init, cache: "no-store" });
  if (response.status === 401) throw new SessionExpiredError();
  if (response.status === 404) throw new ApiError("invalidInvite");
  if (response.status === 409) throw new ApiError("alreadyInGroup");
  if (response.status === 400) throw new ApiError("invalidGroup");
  if (!response.ok) throw new ApiError("groupRequestFailed");
  return response;
}

async function writeGroup(path: string, input: { name: string } | { code: string }): Promise<Group> {
  return (await request(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  })).json();
}

export async function listGroups(signal: AbortSignal): Promise<Group[]> {
  return (await request("", { signal })).json();
}

export function createGroup(name: string) {
  return writeGroup("", { name });
}

export function joinGroup(code: string) {
  return writeGroup("/join", { code });
}
