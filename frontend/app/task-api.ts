import { SessionExpiredError } from "./auth-api";
import type { Task, TaskInput } from "./tasks";

async function request(path: string, init?: RequestInit) {
  const response = await fetch(`/api/tasks${path}`, { ...init, cache: "no-store" });
  if (response.status === 401) throw new SessionExpiredError();
  if (response.status === 403) throw new Error("У вас нет прав на это действие.");
  if (response.status === 404) {
    const error = await response.json().catch(() => null);
    throw new Error(error?.message === "Одна из групп не найдена" ? "Одна из групп не найдена. Обновите страницу." : "Задание не найдено. Обновите список.");
  }
  if (response.status === 400) throw new Error("Проверьте данные задания.");
  if (!response.ok) throw new Error("Сервер недоступен. Попробуйте ещё раз.");
  return response;
}

function writeTask(method: "POST" | "PATCH", path: string, input: TaskInput | { completed: boolean }) {
  return request(path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

export async function listTasks(signal: AbortSignal): Promise<Task[]> {
  return (await request("", { signal })).json();
}

export async function saveTask(input: TaskInput, id?: string): Promise<Task> {
  return (await (id ? writeTask("PATCH", `/${id}`, input) : writeTask("POST", "", input))).json();
}

export async function setTaskCompleted(id: string, completed: boolean): Promise<Task> {
  return (await writeTask("PATCH", `/${id}/completion`, { completed })).json();
}

export async function deleteTask(id: string): Promise<void> {
  await request(`/${id}`, { method: "DELETE" });
}
