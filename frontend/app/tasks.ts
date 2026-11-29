import { translate } from "./messages";
import type { Language } from "./preferences-config";

export const priorities = ["low", "medium", "high"] as const;
export type Priority = (typeof priorities)[number];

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

const locale = { ru: "ru-RU", en: "en-GB" };
const pluralRules = new Intl.PluralRules("ru-RU");

export function deadlineLabel(deadline: string, today: string, language: Language): string {
  const days = daysUntil(deadline, today);
  if (days < 0) return translate(language, "overdue");
  if (days === 0) return translate(language, "today");
  if (days === 1) return translate(language, "tomorrow");
  const category = pluralRules.select(days);
  const unit = translate(language, category === "one" ? "dayOne" : category === "few" ? "dayFew" : "dayMany");
  return translate(language, "dueInDays", { count: days, unit });
}

export function formatDate(value: string, language: Language, options: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }): string {
  return new Date(`${value}T12:00:00`).toLocaleDateString(locale[language], options);
}
