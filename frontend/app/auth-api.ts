export type SessionUser = { id: string; login: string; role: "STUDENT" | "TEACHER" };

type Credentials = { login: string; password: string };

export class SessionExpiredError extends Error {}

export async function currentUser(signal: AbortSignal): Promise<SessionUser | null> {
  const response = await fetch("/api/auth/me", { cache: "no-store", signal });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error("Не удалось проверить вход.");
  return response.json();
}

export async function authenticate(mode: "login" | "register", credentials: Credentials): Promise<SessionUser> {
  const response = await fetch(`/api/auth/${mode}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(credentials),
  });
  if (response.status === 401) throw new Error("Неверный логин или пароль.");
  if (response.status === 409) throw new Error("Этот логин уже занят.");
  if (response.status === 400) throw new Error("Проверьте логин и пароль.");
  if (!response.ok) throw new Error("Сервер недоступен. Попробуйте ещё раз.");
  return response.json();
}

export async function logout() {
  const response = await fetch("/api/auth/logout", { method: "POST" });
  if (!response.ok) throw new Error("Не удалось выйти. Попробуйте ещё раз.");
}
