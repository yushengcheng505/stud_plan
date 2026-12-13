"use client";

import Link from "next/link";
import { useEffect, useReducer, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  ArrowDownIcon, ArrowRightIcon, ArrowUpIcon, CalendarIcon, CheckIcon,
  CheckCircledIcon, ChevronDownIcon, ClockIcon, Cross2Icon, FileTextIcon,
  ListBulletIcon, Pencil1Icon, PlusIcon, ReaderIcon, TrashIcon,
} from "@radix-ui/react-icons";
import { apiErrorKey } from "./api-error";
import { currentUser, logout, SessionExpiredError, type SessionUser } from "./auth-api";
import { AuthForm } from "./auth-form";
import { createGroup, joinGroup, listGroups, shareGroup, type Group } from "./group-api";
import { GroupPanel } from "./group-panel";
import { listDisciplines, listQuizzes, type Discipline } from "./learning-api";
import { LearningNav } from "./learning-nav";
import type { MessageKey } from "./messages";
import { PreferenceControls, usePreferences } from "./preferences";
import { SubjectFilter } from "./subject-filter";
import { deleteTask, listTasks, saveTask, setTaskCompleted } from "./task-api";
import { dateKey, daysUntil, deadlineLabel, formatDate, isValidDate, listSubjects, priorities, subjectKey, type Priority, type Task, type TaskInput } from "./tasks";

type Filter = "all" | "active" | "completed";
type State = { tasks: Activity[]; groups: Group[]; disciplines: Discipline[]; status: "loading" | "ready" | "error"; today: string; subjectFilter: string };
type Activity = Task & { quiz?: true };
type Action = { type: "loaded"; tasks: Activity[]; groups: Group[]; disciplines: Discipline[] } | { type: "group-created" | "group-updated"; group: Group } | { type: "failed" | "retry" | "date" } | { type: "update"; apply: (tasks: Activity[]) => Activity[] } | { type: "subject"; value: string };

function withTasks(state: State, tasks: Activity[]): State {
  const { subjectFilter } = state;
  return { ...state, tasks, subjectFilter: subjectFilter && tasks.some((task) => subjectKey(task.subject) === subjectFilter) ? subjectFilter : "" };
}

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "date": return { ...state, today: dateKey() };
    case "retry": return { ...state, status: "loading" };
    case "failed": return { ...state, status: "error" };
    case "loaded": return withTasks({ ...state, groups: action.groups, disciplines: action.disciplines, status: "ready", today: dateKey() }, action.tasks);
    case "group-created": return { ...state, groups: [...state.groups, action.group] };
    case "group-updated": return { ...state, groups: state.groups.map((group) => group.id === action.group.id ? action.group : group) };
    case "update": return withTasks(state, action.apply(state.tasks));
    case "subject": return { ...state, subjectFilter: action.value };
  }
}

function normalizeGroupName(value: string) {
  return value.trim().toLocaleLowerCase("ru-RU").replaceAll("ё", "е");
}

function Modal({ title, subtitle, children, onClose }: { title: string; subtitle?: string; children: ReactNode; onClose: () => void }) {
  const { t } = usePreferences();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const opener = document.activeElement;
    const dialog = ref.current;
    dialog?.showModal();
    dialog?.querySelector<HTMLElement>("input, .secondary-button")?.focus();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      dialog?.close();
      document.body.style.overflow = previous;
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, []);

  return (
    <dialog ref={ref} className="task-dialog" aria-labelledby="dialog-title" onCancel={(event) => { event.preventDefault(); onClose(); }} onClick={(event) => {
      if (event.target !== event.currentTarget) return;
      const rect = event.currentTarget.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) onClose();
    }}>
      <div className="flex items-start justify-between gap-4">
        <div><h2 id="dialog-title" className="text-xl font-semibold tracking-tight">{title}</h2>{subtitle && <p className="mt-2 text-sm leading-6 text-muted">{subtitle}</p>}</div>
        <button type="button" onClick={onClose} className="icon-button shrink-0" aria-label={t("closeDialog")}><Cross2Icon /></button>
      </div>
      {children}
    </dialog>
  );
}

function TaskForm({ task, groups, disciplines, onSave, onClose, busy, requestError }: { task: Task | null; groups: Group[]; disciplines: Discipline[]; onSave: (task: TaskInput) => void; onClose: () => void; busy: boolean; requestError: MessageKey | null }) {
  const { t } = usePreferences();
  const [error, setError] = useState(false);
  const [groupError, setGroupError] = useState(false);
  const [groupQuery, setGroupQuery] = useState("");
  const [disciplineId, setDisciplineId] = useState(task?.disciplineId ?? (!task && disciplines.length === 1 ? disciplines[0].id : ""));
  const [selectedGroupIds, setSelectedGroupIds] = useState<Set<string>>(() => new Set());
  const groupSearch = useRef<HTMLInputElement>(null);
  const groupList = useRef<HTMLDivElement>(null);
  const publishedGroups = new Set(task?.groups?.map((group) => group.id));
  const discipline = disciplines.find((item) => item.id === disciplineId);
  const available = discipline ? groups.filter((group) => discipline.groups.some(({ id }) => id === group.id)) : groups;
  const query = normalizeGroupName(groupQuery);
  const matchingGroups = available.filter((group) => normalizeGroupName(group.name).includes(query));
  const selectedCount = publishedGroups.size + selectedGroupIds.size;
  const formError = error ? "taskFormError" : requestError;

  function selectGroup(id: string, checked: boolean) {
    setSelectedGroupIds((current) => {
      const next = new Set(current);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
    if (checked) setGroupError(false);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    const title = String(data.get("title") ?? "").trim();
    const subject = discipline?.name ?? String(data.get("subject") ?? "").trim();
    const deadline = String(data.get("deadline") ?? "");
    const groupIds = [...selectedGroupIds];
    if (!selectedCount) {
      setError(false);
      setGroupError(true);
      (groupList.current?.querySelector<HTMLInputElement>('input[type="checkbox"]:enabled') ?? groupSearch.current)?.focus();
      return;
    }
    if (!title || !subject || !isValidDate(deadline)) {
      setError(true);
      return;
    }
    setError(false);
    onSave({ title, subject, disciplineId: discipline?.id, deadline, groupIds: groupIds.length ? groupIds : undefined, description: String(data.get("description") ?? "").trim(), priority: data.get("priority") as Priority });
  }

  return (
    <Modal title={t(task ? "editAssignment" : "newAssignment")} subtitle={t("assignmentHint")} onClose={onClose}>
      <form className="mt-6 grid gap-5" onSubmit={submit} aria-busy={busy}>
        <fieldset disabled={busy} className="grid min-w-0 gap-5">
          <label className="form-field">{t("assignmentTitle")} <input name="title" placeholder={t("assignmentExample")} defaultValue={task?.title} required maxLength={140} autoFocus /></label>
          {!!disciplines.length && <label className="form-field">{t("selectDiscipline")}<select value={disciplineId} onChange={(event) => {
            const next = disciplines.find(({ id }) => id === event.target.value);
            setSelectedGroupIds((current) => next ? new Set([...current].filter((id) => next.groups.some((group) => group.id === id))) : current);
            setDisciplineId(event.target.value);
          }}><option value="">{t("customSubject")}</option>{disciplines.map((item) => <option key={item.id} value={item.id} disabled={[...publishedGroups].some((id) => !item.groups.some((group) => group.id === id))}>{item.name}</option>)}</select></label>}
          {!discipline && <label className="form-field">{t("subject")} <input name="subject" placeholder={t("subjectExample")} defaultValue={task?.subject} required maxLength={80} /></label>}
          <fieldset className="min-w-0" aria-describedby={groupError ? "task-groups-error" : "task-groups-hint"}>
            <legend className="text-xs font-medium">{t("groups")}</legend>
            <p id="task-groups-hint" className="mt-1 text-xs leading-5 text-accent">{t(publishedGroups.size ? "addGroupsHint" : "selectGroupsHint")}</p>
            {groups.length > 0 && <label className="form-field mt-3">{t("groupSearch")}
              <input ref={groupSearch} type="search" value={groupQuery} placeholder={t("groupExample")} onChange={(event) => { setGroupQuery(event.target.value); if (groupList.current) groupList.current.scrollTop = 0; }} onKeyDown={(event) => { if (event.key === "Enter" && !event.nativeEvent.isComposing) event.preventDefault(); }} />
            </label>}
            <p role="status" className="mt-2 text-xs leading-5 text-accent">{t("selectedCount", { count: selectedCount })}{query && ` · ${t("foundCount", { count: matchingGroups.length })}`}</p>
            {groupError && <p role="alert" id="task-groups-error" className="text-xs leading-5 text-danger">{t("selectGroupError")}</p>}
            {matchingGroups.length ? <div ref={groupList} className="mt-2 grid max-h-48 gap-2 overflow-y-auto overscroll-contain p-0.5">
              {matchingGroups.map((group) => {
                const published = publishedGroups.has(group.id);
                return (
                  <label key={group.id} className="flex min-h-11 items-center gap-3 rounded-lg border border-line bg-surface px-3 py-2 has-checked:border-accent/35 has-checked:bg-accent-soft has-focus-visible:outline-2 has-focus-visible:outline-offset-1 has-focus-visible:outline-accent has-[:enabled]:cursor-pointer">
                    <input type="checkbox" checked={published || selectedGroupIds.has(group.id)} disabled={published} aria-invalid={groupError || undefined} aria-describedby={groupError ? "task-groups-error" : undefined} className="size-4 shrink-0 accent-accent" onChange={(event) => selectGroup(group.id, event.target.checked)} />
                    <span className="min-w-0 [overflow-wrap:anywhere] text-sm">{group.name}{published && <span className="block text-xs text-accent">{t("alreadyPublished")}</span>}</span>
                  </label>
                );
              })}
            </div> : <p className="mt-2 rounded-lg border border-dashed border-line px-3 py-2 text-sm text-accent">{t(query ? "groupsNoMatch" : "noGroupsToSelect")}</p>}
          </fieldset>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <label className="form-field">{t("dueDate")} <input name="deadline" type="date" defaultValue={task?.deadline ?? dateKey()} required min="0001-01-01" max="9999-12-31" /></label>
            <label className="form-field">{t("priority")} <select name="priority" defaultValue={task?.priority ?? "medium"}>{priorities.map((value) => <option key={value} value={value}>{t(value)}</option>)}</select></label>
          </div>
          <label className="form-field">{t("description")} <span className="-mt-1 text-xs font-normal text-muted">{t("descriptionHint")}</span><textarea name="description" placeholder={t("descriptionExample")} rows={3} defaultValue={task?.description} maxLength={2000} /></label>
        </fieldset>
        {formError && <p className="text-sm text-danger" role="alert">{t(formError)}</p>}
        <div className="flex flex-wrap justify-end gap-3 border-t border-line pt-5"><button type="button" className="secondary-button" disabled={busy} onClick={onClose}>{t("cancel")}</button><button className="primary-button" type="submit" disabled={busy}>{t(busy ? "saving" : task ? "saveChanges" : "addAssignment")}</button></div>
      </form>
    </Modal>
  );
}

function TaskGroupProgress({ groups = [], focusedGroupId }: { groups?: Task["groups"]; focusedGroupId: string }) {
  const { t } = usePreferences();
  const [expanded, setExpanded] = useState(false);
  const previewLimit = 3;
  const focusedGroup = groups.find((group) => group.id === focusedGroupId);
  const orderedGroups = focusedGroup ? [focusedGroup, ...groups.filter((group) => group.id !== focusedGroupId)] : groups;
  const displayedGroups = expanded ? orderedGroups : orderedGroups.slice(0, previewLimit);

  if (!groups.length) return <p className="mt-3 text-xs text-accent">{t("noAssignmentGroups")}</p>;

  return (
    <div className="mt-3">
      <ul aria-label={t("progressByGroup")} className="grid gap-1.5 text-xs text-accent">
        {displayedGroups.map((group) => <li key={group.id} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 rounded-md bg-background px-2.5 py-2"><span className="min-w-0 [overflow-wrap:anywhere] font-medium">{group.name}</span><span>{t("groupProgress", { done: group.completed, total: group.total })}</span></li>)}
      </ul>
      {groups.length > previewLimit && <button type="button" aria-expanded={expanded} className="mt-1 inline-flex min-h-11 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-accent hover:bg-accent-soft" onClick={() => setExpanded(!expanded)}><ChevronDownIcon aria-hidden="true" className={expanded ? "rotate-180" : undefined} />{expanded ? t("collapseGroups") : t("showMore", { count: groups.length - previewLimit })}</button>}
    </div>
  );
}

export default function Home() {
  const { t } = usePreferences();
  const [user, setUser] = useState<SessionUser | null>();
  const [attempt, setAttempt] = useState(0);
  const [authError, setAuthError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    currentUser(controller.signal).then(
      (user) => { if (!controller.signal.aborted) setUser(user); },
      () => { if (!controller.signal.aborted) setAuthError(true); },
    );
    return () => controller.abort();
  }, [attempt]);

  if (user === undefined) {
    return <main className="grid min-h-dvh place-items-center px-5"><div className="grid justify-items-center gap-4 text-center text-sm text-muted">{authError ? <><p role="alert">{t("sessionFailed")}</p><button className="secondary-button" onClick={() => { setAuthError(false); setAttempt((n) => n + 1); }}>{t("retry")}</button><PreferenceControls /></> : <p role="status">{t("checkingSession")}</p>}</div></main>;
  }
  if (user === null) return <AuthForm onAuthenticated={setUser} />;
  return <Dashboard key={user.id} user={user} setUser={setUser} />;
}

function Dashboard({ user, setUser }: { user: SessionUser; setUser: (user: null) => void }) {
  const { language, t } = usePreferences();
  const isTeacher = user.role === "TEACHER";
  const [state, dispatch] = useReducer(reducer, { tasks: [], groups: [], disciplines: [], status: "loading", today: "", subjectFilter: "" });
  const [filter, setFilter] = useState<Filter>("all");
  const [groupFilter, setGroupFilter] = useState("");
  const [sort, setSort] = useState("asc");
  const [form, setForm] = useState<{ task: Task | null } | null>(null);
  const [deleting, setDeleting] = useState<Task | null>(null);
  const [notice, setNotice] = useState<MessageKey | null>(null);
  const [requestError, setRequestError] = useState<MessageKey | null>(null);
  const [busy, setBusy] = useState(false);
  const writing = useRef(false);
  const { tasks, groups, disciplines, status, today, subjectFilter } = state;
  const ready = status === "ready";

  useEffect(() => {
    if (status !== "loading") return;
    const controller = new AbortController();
    const { signal } = controller;
    Promise.all([listTasks(signal), listGroups(signal), isTeacher ? listDisciplines(signal) : Promise.resolve([]), isTeacher ? Promise.resolve([]) : listQuizzes(signal)]).then(
      ([assignments, groups, disciplines, quizzes]) => {
        if (!signal.aborted) dispatch({ type: "loaded", tasks: [...assignments, ...quizzes.map((quiz): Activity => ({ ...quiz, quiz: true, priority: "medium", description: "" }))], groups, disciplines });
      },
      (error) => {
        if (signal.aborted) return;
        if (error instanceof SessionExpiredError) setUser(null);
        else dispatch({ type: "failed" });
      },
    );
    return () => controller.abort();
  }, [isTeacher, setUser, status]);

  useEffect(() => {
    if (!ready) return;
    const target = document.getElementById(window.location.hash.slice(1));
    if (target?.id.startsWith("task-")) { target.scrollIntoView({ block: "center" }); target.focus({ preventScroll: true }); }
  }, [ready]);

  useEffect(() => {
    const refreshDate = () => dispatch({ type: "date" });
    const timer = window.setInterval(refreshDate, 60000);
    window.addEventListener("focus", refreshDate);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", refreshDate); };
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  async function mutate(operation: () => Promise<void>, message: MessageKey | null = null) {
    if (writing.current) return;
    writing.current = true;
    setBusy(true);
    setNotice(null);
    setRequestError(null);
    try {
      await operation();
      setNotice(message);
    } catch (error) {
      if (error instanceof SessionExpiredError) setUser(null);
      else setRequestError(apiErrorKey(error));
    } finally {
      writing.current = false;
      setBusy(false);
    }
  }

  function submitGroup(value: string) {
    void mutate(async () => {
      if (isTeacher) dispatch({ type: "group-created", group: await createGroup(value) });
      else {
        await joinGroup(value);
        dispatch({ type: "retry" });
      }
    }, isTeacher ? "groupCreated" : "groupJoined");
  }

  function addGroupTeacher(id: string, login: string) {
    void mutate(async () => { dispatch({ type: "group-updated", group: await shareGroup(id, login) }); }, "groupShared");
  }

  function openForm(task: Task | null) {
    setRequestError(null);
    setForm({ task });
  }

  function closeDialog() {
    if (writing.current) return;
    setRequestError(null);
    setForm(null);
    setDeleting(null);
  }

  function toggleTask(task: Task) {
    void mutate(async () => {
      const updated = await setTaskCompleted(task.id, !task.completed);
      dispatch({ type: "update", apply: (items) => items.map((item) => item.id === task.id ? updated : item) });
    }, task.completed ? "taskReopened" : "taskCompleted");
  }

  function submitTask(input: TaskInput, original: Task | null) {
    void mutate(async () => {
      const saved = await saveTask(input, original?.id);
      dispatch({ type: "update", apply: (items) => original ? items.map((item) => item.id === saved.id ? saved : item) : [...items, saved] });
      setForm(null);
    }, original ? "changesSaved" : "taskAdded");
  }

  function removeTask(task: Task) {
    void mutate(async () => {
      await deleteTask(task.id);
      dispatch({ type: "update", apply: (items) => items.filter((item) => item.id !== task.id) });
      setDeleting(null);
    }, "taskDeleted");
  }

  const active = tasks.filter((task) => !task.completed);
  const completed = tasks.length - active.length;
  const upcoming = active.filter((task) => daysUntil(task.deadline, today) >= 0).sort((a, b) => a.deadline.localeCompare(b.deadline));
  const thisWeek = upcoming.filter((task) => daysUntil(task.deadline, today) <= 7);
  const overdue = active.filter((task) => task.deadline < today).length;
  const subjects = listSubjects(tasks, language);
  const subjectTasks = subjectFilter ? tasks.filter((task) => subjectKey(task.subject) === subjectFilter) : tasks;
  const subjectCompleted = subjectTasks.filter((task) => task.completed).length;
  const visible = subjectTasks
    .filter((task) => isTeacher
      ? !groupFilter || task.groups?.some((group) => group.id === groupFilter)
      : filter === "all" || (filter === "completed" ? task.completed : !task.completed))
    .sort((a, b) => (sort === "asc" ? 1 : -1) * a.deadline.localeCompare(b.deadline));
  const filters: { value: Filter; label: string; count: number }[] = [
    { value: "all", label: t("all"), count: subjectTasks.length },
    { value: "active", label: t("active"), count: subjectTasks.length - subjectCompleted },
    { value: "completed", label: t("completedFilter"), count: subjectCompleted },
  ];
  const progress = tasks.length ? Math.round(completed / tasks.length * 100) : 0;

  return (
    <div className="min-h-dvh">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-5 sm:px-8">
          <div className="flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent text-on-accent"><ReaderIcon className="size-6" aria-hidden="true" /></span>
            <div><div className="text-xl font-bold tracking-tight">{t("brandFirst")}<span className="text-accent">{t("brandLast")}</span></div><p className="mt-0.5 text-xs text-muted">{t("brandTagline")}</p></div>
          </div>
          <div className="min-w-0 text-right text-xs sm:ml-auto"><div className="font-semibold">{t(isTeacher ? "teacher" : "student")}</div><div className="max-w-28 truncate text-muted" title={user.login}>{user.login}</div></div>
          <PreferenceControls className="w-full sm:w-auto">
            <button className="secondary-button min-h-11 shrink-0" disabled={busy} onClick={() => void mutate(async () => { await logout(); setUser(null); })}>{t("signOut")}</button>
          </PreferenceControls>
        </div>
      </header>

      <main className="mx-auto max-w-[1200px] px-5 pb-12 pt-7 sm:px-8">
        <div className="mb-7"><LearningNav section="home" /></div>
        <div className="mb-7 flex flex-wrap items-end justify-between gap-5">
          <div><div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">{t("headlineTag")}</div><h1 className="text-[29px] font-semibold leading-tight tracking-tight sm:text-[34px]">{t("headline")}</h1><p className="mt-2 text-sm leading-6 text-muted">{t("headlineHint")}</p></div>
          <div className="flex items-center gap-2.5 rounded-lg border border-line bg-surface px-3.5 py-2.5 text-xs text-muted"><CalendarIcon className="size-4 text-accent" /><span>{ready ? formatDate(today, language, { day: "numeric", month: "long", year: "numeric" }) : t("today")}</span></div>
        </div>

        <section aria-label={t("overview")} className={`mb-9 grid grid-cols-1 gap-4 ${isTeacher ? "sm:grid-cols-2" : "sm:grid-cols-3"}`}>
          <div className="stat-card"><div className="flex items-center justify-between"><span className="text-sm font-medium text-muted">{t(isTeacher ? "publishedAssignments" : "activeAssignments")}</span><span className="stat-icon"><ListBulletIcon /></span></div><div className="mt-3 flex items-baseline gap-3"><strong className="text-[34px] font-semibold leading-none tracking-tight">{ready ? active.length : "—"}</strong><span className="text-xs text-muted">{t(isTeacher ? "availableToStudents" : "inYourList")}</span></div><p className="mt-4 text-xs text-muted">{overdue ? t("overdueCount", { count: overdue }) : t("stepByStep")}</p></div>
          {!isTeacher && <div className="stat-card"><div className="flex items-center justify-between"><span className="text-sm font-medium text-muted">{t("completed")}</span><span className="stat-icon"><CheckCircledIcon /></span></div><div className="mt-3 flex items-baseline gap-3"><strong className="text-[34px] font-semibold leading-none tracking-tight">{ready ? completed : "—"}</strong><span className="text-xs text-muted">{ready && tasks.length ? t("assignmentTotal", { count: tasks.length }) : t("assignments")}</span></div><div className="mt-4 flex items-center gap-3"><div className="h-1.5 flex-1 overflow-hidden rounded-full bg-soft"><div className="h-full rounded-full bg-accent" style={{ width: `${progress}%` }} /></div><span className="text-[11px] text-muted">{progress}%</span></div></div>}
          <div className="stat-card border-accent/20 bg-accent-soft"><div className="flex items-center justify-between"><span className="text-sm font-medium text-accent">{t("upcomingDeadlines")}</span><span className="stat-icon bg-surface"><ClockIcon /></span></div><div className="mt-3 flex items-baseline gap-3"><strong className="text-[34px] font-semibold leading-none tracking-tight">{ready ? thisWeek.length : "—"}</strong><span className="text-xs text-muted">{t("nextSevenDays")}</span></div><p className="mt-4 text-xs text-muted">{t(thisWeek.length ? "upcomingHint" : "noRush")}</p></div>
        </section>

        {status === "error" && <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-danger-line bg-danger-surface p-4 text-sm text-danger"><p role="alert">{t("tasksLoadFailed")}</p><button type="button" className="secondary-button" onClick={() => dispatch({ type: "retry" })}>{t("retryLoading")}</button></div>}
        {requestError && !form && !deleting && <p role="alert" className="mb-6 rounded-xl border border-danger-line bg-danger-surface p-4 text-sm leading-6 text-danger">{t(requestError)}</p>}
        {ready && <GroupPanel groups={groups} teacher={isTeacher} busy={busy} onSubmit={submitGroup} onShare={addGroupTeacher} />}

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_292px]">
          <section aria-labelledby="tasks-heading" className="min-w-0">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-4"><div className="flex items-center gap-2.5"><h2 id="tasks-heading" className="text-xl font-semibold tracking-tight">{t(isTeacher ? "myAssignments" : "activities")}</h2><span className="rounded-md bg-surface px-2 py-0.5 text-xs text-muted ring-1 ring-line">{ready ? tasks.length : "—"}</span></div>{isTeacher && groups.length > 0 && <button className="primary-button" disabled={!ready || busy} onClick={() => openForm(null)}><PlusIcon className="size-4" />{t("addAssignment")}</button>}</div>
            <div className="mb-4 flex flex-wrap items-end gap-3" role="group" aria-label={t("taskFilters")}>
              <SubjectFilter subjects={subjects} value={subjectFilter} disabled={!ready} onChange={(value) => dispatch({ type: "subject", value })} />
              {isTeacher && groups.length > 0 && <label className="form-field w-full sm:w-52">{t("filterByGroup")}
                <select className="min-h-11 truncate" value={groupFilter} onChange={(event) => setGroupFilter(event.target.value)}>
                  <option value="">{t("allGroups")}</option>
                  {groups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}
                </select>
              </label>}
              {!isTeacher && <div className="flex flex-wrap rounded-lg border border-line bg-surface p-1">{filters.map((item) => <button key={item.value} type="button" aria-pressed={filter === item.value} onClick={() => setFilter(item.value)} className={`filter-button ${filter === item.value ? "filter-selected" : ""}`}>{item.label}<span className="hidden text-[10px] opacity-75 xl:inline">{ready ? item.count : "—"}</span></button>)}</div>}
              <label className="flex items-center gap-1.5 text-xs text-muted">{sort === "asc" ? <ArrowDownIcon /> : <ArrowUpIcon />}<span className="sr-only">{t("sortByDueDate")}</span><select className="sort-select" value={sort} onChange={(event) => setSort(event.target.value)}><option value="asc">{t("soonestFirst")}</option><option value="desc">{t("latestFirst")}</option></select><ChevronDownIcon className="pointer-events-none -ml-5" /></label>
            </div>

            <div className="grid gap-3" aria-busy={!ready}>
              {!ready && [1, 2, 3].map((item) => <div key={item} className="h-40 rounded-xl border border-line bg-surface p-5"><div className="h-4 w-2/3 rounded bg-soft" /><div className="mt-4 h-3 w-1/3 rounded bg-soft" /><div className="mt-9 h-7 w-24 rounded bg-soft" /></div>)}
              {ready && visible.map((task) => task.quiz ? (
                <article key={task.id} className="task-card">
                  <div className="flex flex-wrap items-start justify-between gap-2"><h3 className="break-words font-semibold"><Link href={`/quizzes/${task.id}`} className="text-accent underline-offset-4 hover:underline">{task.title}</Link></h3><span className="priority priority-medium">{t("quiz")}</span></div>
                  <p className="mt-1 break-words text-sm text-muted">{task.subject} · <time dateTime={task.deadline}>{formatDate(task.deadline, language)}</time></p>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3"><span className={`text-xs font-medium ${!task.completed && daysUntil(task.deadline, today) <= 1 ? "text-danger" : "text-muted"}`}>{task.completed ? t("quizSubmitted") : deadlineLabel(task.deadline, today, language)}</span><Link href={`/quizzes/${task.id}`} className="secondary-button min-h-11">{t(task.completed ? "viewResults" : "openQuiz")}</Link></div>
                </article>
              ) : (
                <article key={task.id} id={`task-${task.id}`} tabIndex={-1} data-task-id={task.id} data-deadline={task.deadline} className={`task-card ${task.completed ? "task-completed" : ""}`}>
                  <div className="flex items-start gap-3.5">
                    {!isTeacher && <button disabled={busy} className={`task-checkbox mt-0.5 shrink-0 ${task.completed ? "checked" : ""}`} aria-label={`${t(task.completed ? "markActive" : "markComplete")}: ${task.title}`} aria-pressed={task.completed} onClick={() => toggleTask(task)}>{task.completed && <CheckIcon className="size-3.5" />}</button>}
                    <div className="min-w-0 flex-1"><div className="flex flex-wrap items-start justify-between gap-2"><h3 className={`task-title text-[14px] font-semibold leading-6 ${task.completed ? "text-muted line-through decoration-muted" : ""}`}>{task.title}</h3><span className={`priority priority-${task.priority}`}><span className="size-1 rounded-full bg-current" />{t(task.priority)}</span></div><div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted"><span className="min-w-0 max-w-full [overflow-wrap:anywhere]">{task.subject}</span><span aria-hidden="true">•</span><span className="inline-flex items-center gap-1"><CalendarIcon className="size-3" /><time dateTime={task.deadline}>{formatDate(task.deadline, language)}</time></span></div>{task.description && <p className="mt-2.5 whitespace-pre-wrap break-words text-xs leading-5 text-muted">{task.description}</p>}</div>
                  </div>
                  {isTeacher && <TaskGroupProgress groups={task.groups} focusedGroupId={groupFilter} />}
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                    <span className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${!task.completed && daysUntil(task.deadline, today) <= 1 ? "text-danger" : "text-muted"}`}>{task.completed ? <CheckCircledIcon className="size-3.5" /> : <ClockIcon className="size-3.5" />}{task.completed ? t("completed") : deadlineLabel(task.deadline, today, language)}</span>
                    {isTeacher ? <div className="flex items-center gap-1"><button className="task-action text-muted" disabled={busy} onClick={() => openForm(task)}><Pencil1Icon />{t("edit")}</button><button className="icon-button delete-button" aria-label={`${t("deleteAssignment")}: ${task.title}`} title={t("deleteAssignment")} disabled={busy} onClick={() => { setRequestError(null); setDeleting(task); }}><TrashIcon /></button></div> : <button disabled={busy} onClick={() => toggleTask(task)} className={`task-action ${task.completed ? "text-muted" : "text-accent"}`}><CheckIcon />{t(task.completed ? "undoCompletion" : "markComplete")}</button>}
                  </div>
                </article>
              ))}
              {ready && visible.length === 0 && <div className="rounded-xl border border-dashed border-line bg-surface px-5 py-14 text-center">
                <span className="mx-auto mb-4 flex size-12 items-center justify-center rounded-xl bg-accent-soft text-accent"><FileTextIcon className="size-6" aria-hidden="true" /></span>
                <h3 className="font-semibold">{t(subjectFilter ? "emptySubjectFilter" : isTeacher ? groupFilter ? "emptyGroup" : "noPublished" : filter === "completed" ? "noCompleted" : filter === "active" && tasks.length ? "allDone" : "noAssignments")}</h3>
                {subjectFilter
                  ? <button type="button" className="secondary-button mt-4" onClick={() => { document.getElementById("subject-filter")?.focus(); dispatch({ type: "subject", value: "" }); }}>{t("showAllSubjects")}</button>
                  : isTeacher && groupFilter
                    ? <button type="button" className="secondary-button mt-4" onClick={() => setGroupFilter("")}>{t("showAllGroups")}</button>
                    : <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-muted">{t(isTeacher ? "emptyTeacherHint" : filter === "completed" ? "emptyCompletedHint" : "emptyStudentHint")}</p>}
              </div>}
            </div>
            {ready && tasks.length > 0 && <p role="status" className="mt-4 text-center text-xs text-accent">{t("showingTasks", { count: visible.length, total: tasks.length })}</p>}
          </section>

          <aside className="grid gap-4 lg:pt-0" aria-label={t("upcomingDeadlines")}>
            <section className="rounded-xl border border-line bg-surface p-5">
              <div className="flex items-center gap-2"><CalendarIcon className="size-4 text-accent" /><h2 className="text-sm font-semibold">{t("onTheHorizon")}</h2></div><p className="mt-1.5 text-xs text-muted">{t("deadlinesHint")}</p>
              <div className="mt-5 grid gap-5">{upcoming.slice(0, 3).map((task) => <div key={task.id} className="flex items-start gap-3"><div className="flex w-10 shrink-0 flex-col items-center rounded-lg border border-line bg-background py-1.5"><span className="text-base font-semibold leading-5">{Number(task.deadline.slice(-2))}</span><span className="mt-0.5 text-[9px] uppercase text-muted">{formatDate(task.deadline, language, { month: "short" }).replace(".", "")}</span></div><div className="min-w-0"><h3 className="break-words text-xs font-medium leading-5">{task.title}</h3><p className="mt-0.5 break-words text-[10px] leading-4 text-muted">{task.subject}</p><span className={`mt-1 inline-block text-[10px] font-medium ${daysUntil(task.deadline, today) <= 1 ? "text-danger" : "text-accent"}`}>{deadlineLabel(task.deadline, today, language)}</span></div></div>)}{ready && !upcoming.length && <p className="text-xs leading-6 text-muted">{t("noDeadlines")} {t(overdue > 0 ? "checkOverdue" : "takeABreath")}</p>}{!ready && <div className="h-24 rounded-lg bg-soft" />}</div>
              {upcoming.length > 3 && <button className="mt-5 flex w-full items-center justify-between border-t border-line pt-4 text-xs font-medium text-accent" onClick={() => { dispatch({ type: "subject", value: "" }); setGroupFilter(""); setFilter("active"); setSort("asc"); document.getElementById("tasks-heading")?.scrollIntoView({ block: "start" }); }}>{t("allActive")}<ArrowRightIcon /></button>}
            </section>
            <section className="rounded-xl border border-accent/15 bg-accent-soft p-5"><span className="mb-3 flex size-8 items-center justify-center rounded-lg bg-surface text-accent"><ReaderIcon className="size-4" /></span><h2 className="text-sm font-semibold">{t("smallSteps")}</h2><p className="mt-2 text-xs leading-6 text-muted">{t("encouragement")}</p><div className="mt-4 h-px bg-accent/10" /><p className="mt-3 text-[10px] font-medium text-accent">{t("yourPace")}</p></section>
            <p className="px-2 text-center text-[10px] leading-5 text-muted">{t(isTeacher ? "teacherFootnote" : "studentFootnote")}</p>
          </aside>
        </div>
      </main>
      <footer className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-2 border-t border-line px-5 py-5 text-[10px] text-muted sm:px-8"><span className="font-semibold">{t("brandFirst")}{t("brandLast")} <span className="ml-2 font-normal">{t("builtByStudents")}</span></span><span>{t("projectTagline")}</span></footer>
      <div role="status" aria-live="polite" className={`save-notice ${notice ? "visible" : ""}`}>{notice && <><CheckCircledIcon className="size-4 shrink-0" />{t(notice)}</>}</div>

      {form && <TaskForm task={form.task} groups={groups} disciplines={disciplines} busy={busy} requestError={requestError} onClose={closeDialog} onSave={(input) => submitTask(input, form.task)} />}
      {deleting && <Modal title={t("confirmDelete")} onClose={closeDialog}><p className="mt-4 break-words text-sm leading-6 text-muted">{t("confirmDeleteHint", { title: deleting.title })}</p>{requestError && <p className="mt-3 text-sm text-danger" role="alert">{t(requestError)}</p>}<div className="mt-6 flex flex-wrap justify-end gap-3"><button className="secondary-button" autoFocus disabled={busy} onClick={closeDialog}>{t("cancel")}</button><button className="danger-button" disabled={busy} onClick={() => removeTask(deleting)}>{t(busy ? "deleting" : "deleteAssignment")}</button></div></Modal>}
    </div>
  );
}
