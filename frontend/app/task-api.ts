import type { Task, TaskInput } from "./tasks";

async function request(path: string, init?: RequestInit) {
  const response = await fetch(`/api/tasks${path}`, { ...init, cache: "no-store" });
  if (response.status === 404) throw new Error("Задание не найдено. Обновите список.");
  if (response.status === 400) throw new Error("Проверьте данные задания.");
  if (!response.ok) throw new Error("Сервер недоступен. Попробуйте ещё раз.");
  return response;
}

function writeTask(method: "POST" | "PATCH", path: string, input: Partial<Omit<Task, "id">>) {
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
  return (await writeTask("PATCH", `/${id}`, { completed })).json();
}

export async function deleteTask(id: string): Promise<void> {
  await request(`/${id}`, { method: "DELETE" });
}
