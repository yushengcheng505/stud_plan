export type Priority = "low" | "medium" | "high";

export type Task = {
  id: string;
  title: string;
  subject: string;
  description: string;
  deadline: string;
  priority: Priority;
  completed: boolean;
  groups?: { id: string; name: string; completed: number; total: number }[];
};

export type TaskInput = Omit<Task, "id" | "completed" | "groups"> & { groupIds?: string[] };
export const priorities: Record<Priority, string> = {
  low: "Низкий",
  medium: "Средний",
  high: "Высокий",
};

export function dateKey(date = new Date()): string {
  return `${String(date.getFullYear()).padStart(4, "0")}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00`);
  return !Number.isNaN(date.getTime()) && dateKey(date) === value;
}

export function daysUntil(deadline: string, today: string): number {
  return Math.round((Date.parse(`${deadline}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000);
}

export function deadlineLabel(deadline: string, today: string): string {
  const days = daysUntil(deadline, today);
  if (days < 0) return "Просрочено";
  if (days === 0) return "Сегодня";
  if (days === 1) return "Завтра";
  const ending = days % 10 === 1 && days % 100 !== 11 ? "день" : [2, 3, 4].includes(days % 10) && ![12, 13, 14].includes(days % 100) ? "дня" : "дней";
  return `Через ${days} ${ending}`;
}

export function formatDate(value: string): string {
  return new Date(`${value}T12:00:00`).toLocaleDateString("ru-RU", { day: "numeric", month: "short", year: "numeric" });
}
