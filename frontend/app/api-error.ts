import type { MessageKey } from "./messages";

export class ApiError extends Error {
  constructor(readonly key: MessageKey) {
    super(key);
  }
}

export function apiErrorKey(error: unknown): MessageKey {
  return error instanceof ApiError ? error.key : "networkError";
}
