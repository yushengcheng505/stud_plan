import { ApiError } from "./api-error";
import { SessionExpiredError } from "./auth-api";

export type Discipline = { id: string; name: string; teacher: string; groups: { id: string; name: string }[] };
export type Material = { id: string; topic: string; title: string; body: string; url: string | null };
type Activity = { id: string; title: string; deadline: string; completed: boolean };
export type QuizSummary = Activity & { disciplineId: string; subject: string };
export type DisciplineDetail = Discipline & { materials: Material[]; tasks: Activity[]; quizzes: QuizSummary[] };
export type Question = { prompt: string; options: string[] };
export type QuizAttempt = { answers: number[]; submitted: boolean; score: number | null };
export type QuizDetail = QuizSummary & ({ role: "TEACHER"; total: number; results: { login: string; score: number }[] } | { role: "STUDENT"; questions: Question[]; attempt: QuizAttempt });
export type QuizInput = { title: string; deadline: string; questions: (Question & { correct: number })[] };

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api/${path}`, { ...init, cache: "no-store" });
  if (response.status === 401) throw new SessionExpiredError();
  if (response.status === 403) throw new ApiError("forbidden");
  if (response.status === 404) throw new ApiError("learningNotFound");
  if (response.status === 409) throw new ApiError("learningConflict");
  if (response.status === 400) throw new ApiError("invalidLearningInput");
  if (!response.ok) throw new ApiError("serviceUnavailable");
  return response.json();
}

function write<T>(path: string, input: unknown, method = "POST") {
  return request<T>(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) });
}

export const listDisciplines = (signal: AbortSignal) => request<Discipline[]>("disciplines", { signal });
export const getDiscipline = (id: string, signal: AbortSignal) => request<DisciplineDetail>(`disciplines/${encodeURIComponent(id)}`, { signal });
export const createDiscipline = (input: { name: string; groupIds: string[] }) => write<Discipline>("disciplines", input);
export const addMaterial = (id: string, input: { topic: string; title: string; body?: string; url?: string }) => write<Material>(`disciplines/${id}/materials`, input);
export const publishQuiz = (id: string, input: QuizInput) => write<QuizSummary>(`disciplines/${id}/quizzes`, input);
export const listQuizzes = (signal: AbortSignal) => request<QuizSummary[]>("quizzes", { signal });
export const getQuiz = (id: string, signal: AbortSignal) => request<QuizDetail>(`quizzes/${encodeURIComponent(id)}`, { signal });
export const saveQuizAnswers = (id: string, answers: number[]) => write<QuizAttempt>(`quizzes/${id}/answers`, { answers }, "PATCH");
export const submitQuiz = (id: string, answers: number[]) => write<QuizAttempt>(`quizzes/${id}/submit`, { answers });
