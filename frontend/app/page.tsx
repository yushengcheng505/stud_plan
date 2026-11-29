"use client";

import { useEffect, useReducer, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  ArrowDownIcon, ArrowRightIcon, ArrowUpIcon, CalendarIcon, CheckIcon,
  CheckCircledIcon, ChevronDownIcon, ClockIcon, Cross2Icon, FileTextIcon,
  ListBulletIcon, Pencil1Icon, PlusIcon, ReaderIcon, TrashIcon,
} from "@radix-ui/react-icons";
import { currentUser, logout, SessionExpiredError, type SessionUser } from "./auth-api";
import { AuthForm } from "./auth-form";
import { createGroup, joinGroup, listGroups, type Group } from "./group-api";
import { GroupPanel } from "./group-panel";
import { deleteTask, listTasks, saveTask, setTaskCompleted } from "./task-api";
import { dateKey, daysUntil, deadlineLabel, formatDate, isValidDate, priorities, type Priority, type Task, type TaskInput } from "./tasks";

type Filter = "all" | "active" | "completed";
type State = { tasks: Task[]; groups: Group[]; status: "loading" | "ready" | "error"; today: string };
type Action = { type: "loaded"; tasks: Task[]; groups: Group[] } | { type: "group-created"; group: Group } | { type: "failed" | "retry" | "date" } | { type: "update"; apply: (tasks: Task[]) => Task[] };

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "date": return { ...state, today: dateKey() };
    case "retry": return { ...state, status: "loading" };
    case "failed": return { ...state, status: "error" };
    case "loaded": return { tasks: action.tasks, groups: action.groups, status: "ready", today: dateKey() };
    case "group-created": return { ...state, groups: [...state.groups, action.group] };
    case "update": return { ...state, tasks: action.apply(state.tasks) };
  }
}

function normalizeGroupName(value: string) {
  return value.trim().toLocaleLowerCase("ru-RU").replaceAll("ё", "е");
}

function Modal({ title, subtitle, children, onClose }: { title: string; subtitle?: string; children: ReactNode; onClose: () => void }) {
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
        <button type="button" onClick={onClose} className="icon-button shrink-0" aria-label="Закрыть окно"><Cross2Icon /></button>
      </div>
      {children}
    </dialog>
  );
}

function TaskForm({ task, groups, onSave, onClose, busy, requestError }: { task: Task | null; groups: Group[]; onSave: (task: TaskInput) => void; onClose: () => void; busy: boolean; requestError: string }) {
  const [error, setError] = useState("");
  const [groupError, setGroupError] = useState(false);
  const [groupQuery, setGroupQuery] = useState("");
  const [selectedGroupIds, setSelectedGroupIds] = useState<Set<string>>(() => new Set());
  const groupSearch = useRef<HTMLInputElement>(null);
  const groupList = useRef<HTMLDivElement>(null);
  const publishedGroups = new Set(task?.groups?.map((group) => group.id));
  const query = normalizeGroupName(groupQuery);
  const matchingGroups = groups.filter((group) => normalizeGroupName(group.name).includes(query));
  const selectedCount = publishedGroups.size + selectedGroupIds.size;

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
    const subject = String(data.get("subject") ?? "").trim();
    const deadline = String(data.get("deadline") ?? "");
    const groupIds = [...selectedGroupIds];
    if (!selectedCount) {
      setError("");
      setGroupError(true);
      (groupList.current?.querySelector<HTMLInputElement>('input[type="checkbox"]:enabled') ?? groupSearch.current)?.focus();
      return;
    }
    if (!title || !subject || !isValidDate(deadline)) {
      setError("Укажите название, дисциплину и корректный дедлайн.");
      return;
    }
    setError("");
    onSave({ title, subject, deadline, groupIds: groupIds.length ? groupIds : undefined, description: String(data.get("description") ?? "").trim(), priority: data.get("priority") as Priority });
  }

  return (
    <Modal title={task ? "Изменить задание" : "Новое задание"} subtitle="Запишите важное сейчас — и ничего не забудется." onClose={onClose}>
      <form className="mt-6 grid gap-5" onSubmit={submit} aria-busy={busy}>
        <fieldset disabled={busy} className="grid min-w-0 gap-5">
          <label className="form-field">Название задания <input name="title" placeholder="Например, лабораторная №4" defaultValue={task?.title} required maxLength={140} autoFocus /></label>
          <label className="form-field">Дисциплина <input name="subject" placeholder="Например, программирование" defaultValue={task?.subject} required maxLength={80} /></label>
          <fieldset className="min-w-0" aria-describedby={groupError ? "task-groups-error" : "task-groups-hint"}>
            <legend className="text-xs font-medium">Учебные группы</legend>
            <p id="task-groups-hint" className="mt-1 text-xs leading-5 text-accent">
              {publishedGroups.size ? "Можно добавить группы. В уже выбранных группах задание останется опубликованным." : "Отметьте одну или несколько групп, которым нужно показать задание."}
            </p>
            {groups.length > 0 && <label className="form-field mt-3">Поиск по названию группы
              <input ref={groupSearch} type="search" value={groupQuery} placeholder="Например, ИС-21" onChange={(event) => { setGroupQuery(event.target.value); if (groupList.current) groupList.current.scrollTop = 0; }} onKeyDown={(event) => { if (event.key === "Enter" && !event.nativeEvent.isComposing) event.preventDefault(); }} />
            </label>}
            <p role="status" className="mt-2 text-xs leading-5 text-accent">Выбрано: {selectedCount}{query ? ` · Найдено: ${matchingGroups.length}` : ""}</p>
            {groupError && <p role="alert" id="task-groups-error" className="text-xs leading-5 text-red-700">Отметьте хотя бы одну группу.</p>}
            {matchingGroups.length ? <div ref={groupList} className="mt-2 grid max-h-48 gap-2 overflow-y-auto overscroll-contain p-0.5">
              {matchingGroups.map((group) => {
                const published = publishedGroups.has(group.id);
                return (
                  <label key={group.id} className="flex min-h-11 items-center gap-3 rounded-lg border border-line bg-white px-3 py-2 has-checked:border-accent/35 has-checked:bg-accent-soft has-focus-visible:outline-2 has-focus-visible:outline-offset-1 has-focus-visible:outline-accent has-[:enabled]:cursor-pointer">
                    <input type="checkbox" checked={published || selectedGroupIds.has(group.id)} disabled={published} aria-invalid={groupError || undefined} aria-describedby={groupError ? "task-groups-error" : undefined} className="size-4 shrink-0 accent-accent" onChange={(event) => selectGroup(group.id, event.target.checked)} />
                    <span className="min-w-0 [overflow-wrap:anywhere] text-sm">{group.name}{published && <span className="block text-xs text-accent">Уже опубликовано</span>}</span>
                  </label>
                );
              })}
            </div> : <p className="mt-2 rounded-lg border border-dashed border-line px-3 py-2 text-sm text-accent">{query ? "Группы не найдены. Попробуйте ввести часть названия." : "Сначала создайте группу в блоке «Учебные группы»."}</p>}
          </fieldset>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <label className="form-field">Дата дедлайна <input name="deadline" type="date" defaultValue={task?.deadline ?? dateKey()} required min="0001-01-01" max="9999-12-31" /></label>
            <label className="form-field">Приоритет <select name="priority" defaultValue={task?.priority ?? "medium"}>{Object.entries(priorities).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          </div>
          <label className="form-field">Описание <span className="-mt-1 text-xs font-normal text-muted">Необязательно — детали, ссылки или заметки</span><textarea name="description" placeholder="Что нужно сделать?" rows={3} defaultValue={task?.description} maxLength={2000} /></label>
        </fieldset>
        {(error || requestError) && <p className="text-sm text-red-700" role="alert">{error || requestError}</p>}
        <div className="flex justify-end gap-3 border-t border-line pt-5"><button type="button" className="secondary-button" disabled={busy} onClick={onClose}>Отмена</button><button className="primary-button" type="submit" disabled={busy}>{busy ? "Сохраняем…" : task ? "Сохранить изменения" : "Добавить задание"}</button></div>
      </form>
    </Modal>
  );
}

function TaskGroupProgress({ groups = [], focusedGroupId }: { groups?: Task["groups"]; focusedGroupId: string }) {
  const [expanded, setExpanded] = useState(false);
  const previewLimit = 3;
  const focusedGroup = groups.find((group) => group.id === focusedGroupId);
  const orderedGroups = focusedGroup ? [focusedGroup, ...groups.filter((group) => group.id !== focusedGroupId)] : groups;
  const displayedGroups = expanded ? orderedGroups : orderedGroups.slice(0, previewLimit);

  if (!groups.length) return <p className="mt-3 text-xs text-accent">Без группы · Студентам не видно</p>;

  return (
    <div className="mt-3">
      <ul aria-label="Прогресс по группам" className="grid gap-1.5 text-xs text-accent">
        {displayedGroups.map((group) => <li key={group.id} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 rounded-md bg-background px-2.5 py-2"><span className="min-w-0 [overflow-wrap:anywhere] font-medium">{group.name}</span><span>Выполнили {group.completed} из {group.total}</span></li>)}
      </ul>
      {groups.length > previewLimit && <button type="button" aria-expanded={expanded} className="mt-1 inline-flex min-h-11 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-accent hover:bg-accent-soft" onClick={() => setExpanded(!expanded)}><ChevronDownIcon aria-hidden="true" className={expanded ? "rotate-180" : undefined} />{expanded ? "Свернуть список" : `Показать ещё (${groups.length - previewLimit})`}</button>}
    </div>
  );
}

export default function Home() {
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
    return <main className="grid min-h-dvh place-items-center px-5"><div className="grid justify-items-center gap-4 text-center text-sm text-muted">{authError ? <><p role="alert">Не удалось проверить вход. Проверьте, что сервер запущен.</p><button className="secondary-button" onClick={() => { setAuthError(false); setAttempt((n) => n + 1); }}>Повторить</button></> : <p role="status">Проверяем вход…</p>}</div></main>;
  }
  if (user === null) return <AuthForm onAuthenticated={setUser} />;
  return <Dashboard key={user.id} user={user} setUser={setUser} />;
}

function Dashboard({ user, setUser }: { user: SessionUser; setUser: (user: null) => void }) {
  const isTeacher = user.role === "TEACHER";
  const [state, dispatch] = useReducer(reducer, { tasks: [], groups: [], status: "loading", today: "" });
  const [filter, setFilter] = useState<Filter>("all");
  const [groupFilter, setGroupFilter] = useState("");
  const [sort, setSort] = useState("asc");
  const [form, setForm] = useState<{ task: Task | null } | null>(null);
  const [deleting, setDeleting] = useState<Task | null>(null);
  const [notice, setNotice] = useState("");
  const [requestError, setRequestError] = useState("");
  const [busy, setBusy] = useState(false);
  const writing = useRef(false);
  const { tasks, groups, status, today } = state;
  const ready = status === "ready";

  useEffect(() => {
    if (status !== "loading") return;
    const controller = new AbortController();
    Promise.all([listTasks(controller.signal), listGroups(controller.signal)]).then(
      ([tasks, groups]) => { if (!controller.signal.aborted) dispatch({ type: "loaded", tasks, groups }); },
      (error) => {
        if (controller.signal.aborted) return;
        if (error instanceof SessionExpiredError) setUser(null);
        else dispatch({ type: "failed" });
      },
    );
    return () => controller.abort();
  }, [setUser, status]);

  useEffect(() => {
    const refreshDate = () => dispatch({ type: "date" });
    const timer = window.setInterval(refreshDate, 60000);
    window.addEventListener("focus", refreshDate);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", refreshDate); };
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  async function mutate(operation: () => Promise<void>, message: string) {
    if (writing.current) return;
    writing.current = true;
    setBusy(true);
    setNotice("");
    setRequestError("");
    try {
      await operation();
      setNotice(message);
    } catch (error) {
      if (error instanceof SessionExpiredError) setUser(null);
      else setRequestError(error instanceof Error && !(error instanceof TypeError) ? error.message : "Не удалось связаться с сервером. Попробуйте ещё раз.");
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
    }, isTeacher ? "Группа создана" : "Вы вступили в группу");
  }

  function openForm(task: Task | null) {
    setRequestError("");
    setForm({ task });
  }

  function closeDialog() {
    if (writing.current) return;
    setRequestError("");
    setForm(null);
    setDeleting(null);
  }

  function toggleTask(task: Task) {
    void mutate(async () => {
      const updated = await setTaskCompleted(task.id, !task.completed);
      dispatch({ type: "update", apply: (items) => items.map((item) => item.id === task.id ? updated : item) });
    }, task.completed ? "Задание снова активно" : "Задание выполнено. Отличная работа!");
  }

  function submitTask(input: TaskInput, original: Task | null) {
    void mutate(async () => {
      const saved = await saveTask(input, original?.id);
      dispatch({ type: "update", apply: (items) => original ? items.map((item) => item.id === saved.id ? saved : item) : [...items, saved] });
      setForm(null);
    }, original ? "Изменения сохранены" : "Задание добавлено");
  }

  function removeTask(task: Task) {
    void mutate(async () => {
      await deleteTask(task.id);
      dispatch({ type: "update", apply: (items) => items.filter((item) => item.id !== task.id) });
      setDeleting(null);
    }, "Задание удалено");
  }

  const active = tasks.filter((task) => !task.completed);
  const completed = tasks.length - active.length;
  const upcoming = active.filter((task) => daysUntil(task.deadline, today) >= 0).sort((a, b) => a.deadline.localeCompare(b.deadline));
  const thisWeek = upcoming.filter((task) => daysUntil(task.deadline, today) <= 7);
  const overdue = active.filter((task) => task.deadline < today).length;
  const visible = tasks
    .filter((task) => isTeacher
      ? !groupFilter || task.groups?.some((group) => group.id === groupFilter)
      : filter === "all" || (filter === "completed" ? task.completed : !task.completed))
    .sort((a, b) => (sort === "asc" ? 1 : -1) * a.deadline.localeCompare(b.deadline));
  const filters: { value: Filter; label: string; count: number }[] = [
    { value: "all", label: "Все", count: tasks.length }, { value: "active", label: "Активные", count: active.length }, { value: "completed", label: "Выполненные", count: completed },
  ];
  const progress = tasks.length ? Math.round(completed / tasks.length * 100) : 0;

  return (
    <div className="min-h-dvh">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-4 px-5 py-5 sm:px-8">
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-xl bg-accent text-white"><ReaderIcon className="size-6" /></span>
            <div><div className="text-xl font-bold tracking-tight">Студ<span className="text-accent">План</span></div><p className="mt-0.5 text-xs text-muted">Учебные задачи под контролем</p></div>
          </div>
          <div className="flex min-w-0 items-center gap-3">
            <div className="min-w-0 text-right text-xs"><div className="font-semibold">{isTeacher ? "Преподаватель" : "Студент"}</div><div className="truncate text-muted" title={user.login}>{user.login}</div></div>
            <button className="secondary-button shrink-0" disabled={busy} onClick={() => void mutate(async () => { await logout(); setUser(null); }, "")}>Выйти</button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1200px] px-5 pb-12 pt-9 sm:px-8 sm:pt-11">
        <div className="mb-7 flex flex-wrap items-end justify-between gap-5">
          <div><div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">Меньше хаоса. Больше порядка.</div><h1 className="text-[29px] font-semibold leading-tight tracking-tight sm:text-[34px]">Всё успеется.</h1><p className="mt-2 text-sm leading-6 text-muted">Задания, дедлайны и немного спокойствия — в одном месте.</p></div>
          <div className="flex items-center gap-2.5 rounded-lg border border-line bg-white px-3.5 py-2.5 text-xs text-muted"><CalendarIcon className="size-4 text-accent" /><span>{ready ? new Date(`${today}T12:00:00`).toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" }) : "Сегодня"}</span></div>
        </div>

        <section aria-label="Обзор заданий" className={`mb-9 grid grid-cols-1 gap-4 ${isTeacher ? "sm:grid-cols-2" : "sm:grid-cols-3"}`}>
          <div className="stat-card"><div className="flex items-center justify-between"><span className="text-sm font-medium text-muted">{isTeacher ? "Опубликовано заданий" : "Активные задания"}</span><span className="stat-icon"><ListBulletIcon /></span></div><div className="mt-3 flex items-baseline gap-3"><strong className="text-[34px] font-semibold leading-none tracking-tight">{ready ? active.length : "—"}</strong><span className="text-xs text-muted">{isTeacher ? "доступно студентам" : "в твоём списке"}</span></div><p className="mt-4 text-xs text-muted">{overdue ? `${overdue} с истёкшим дедлайном` : "Шаг за шагом — к результату"}</p></div>
          {!isTeacher && <div className="stat-card"><div className="flex items-center justify-between"><span className="text-sm font-medium text-muted">Выполнено</span><span className="stat-icon"><CheckCircledIcon /></span></div><div className="mt-3 flex items-baseline gap-3"><strong className="text-[34px] font-semibold leading-none tracking-tight">{ready ? completed : "—"}</strong><span className="text-xs text-muted">{ready && tasks.length ? `из ${tasks.length} заданий` : "заданий"}</span></div><div className="mt-4 flex items-center gap-3"><div className="h-1.5 flex-1 overflow-hidden rounded-full bg-soft"><div className="h-full rounded-full bg-accent" style={{ width: `${progress}%` }} /></div><span className="text-[11px] text-muted">{progress}%</span></div></div>}
          <div className="stat-card border-accent/20 bg-accent-soft"><div className="flex items-center justify-between"><span className="text-sm font-medium text-accent">Ближайшие дедлайны</span><span className="stat-icon bg-white/75"><ClockIcon /></span></div><div className="mt-3 flex items-baseline gap-3"><strong className="text-[34px] font-semibold leading-none tracking-tight">{ready ? thisWeek.length : "—"}</strong><span className="text-xs text-muted">в ближайшие 7 дней</span></div><p className="mt-4 text-xs text-muted">{thisWeek.length ? "Самое важное — не откладывать" : "Можно планировать без спешки"}</p></div>
        </section>

        {status === "error" && <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"><p role="alert">Не удалось загрузить задания. Проверьте, что сервер и база данных запущены.</p><button type="button" className="secondary-button" onClick={() => dispatch({ type: "retry" })}>Повторить загрузку</button></div>}
        {requestError && !form && !deleting && <p role="alert" className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm leading-6 text-red-800">{requestError}</p>}
        {ready && <GroupPanel groups={groups} teacher={isTeacher} busy={busy} onSubmit={submitGroup} />}

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_292px]">
          <section aria-labelledby="tasks-heading" className="min-w-0">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-4"><div className="flex items-center gap-2.5"><h2 id="tasks-heading" className="text-xl font-semibold tracking-tight">{isTeacher ? "Мои задания" : "Задания моей группы"}</h2><span className="rounded-md bg-white px-2 py-0.5 text-xs text-muted ring-1 ring-line">{ready ? tasks.length : "—"}</span></div>{isTeacher && groups.length > 0 && <button className="primary-button" disabled={!ready || busy} onClick={() => openForm(null)}><PlusIcon className="size-4" />Добавить задание</button>}</div>
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              {isTeacher && groups.length > 0 && <label className="form-field w-full max-w-60">Фильтр по группе
                <select value={groupFilter} onChange={(event) => setGroupFilter(event.target.value)}>
                  <option value="">Все группы</option>
                  {groups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}
                </select>
              </label>}
              {!isTeacher && <div className="flex rounded-lg border border-line bg-white p-1" aria-label="Фильтры заданий">{filters.map((item) => <button key={item.value} aria-pressed={filter === item.value} onClick={() => setFilter(item.value)} className={`filter-button ${filter === item.value ? "filter-selected" : ""}`}>{item.label}<span className="hidden text-[10px] opacity-75 xl:inline">{ready ? item.count : "—"}</span></button>)}</div>}
              <label className="flex items-center gap-1.5 text-xs text-muted">{sort === "asc" ? <ArrowDownIcon /> : <ArrowUpIcon />}<span className="sr-only">Сортировка по дедлайну</span><select aria-label="Сортировка по дедлайну" className="sort-select" value={sort} onChange={(event) => setSort(event.target.value)}><option value="asc">Сначала ближайшие</option><option value="desc">Сначала дальние</option></select><ChevronDownIcon className="pointer-events-none -ml-5" /></label>
            </div>

            <div className="grid gap-3" aria-busy={!ready}>
              {!ready && [1, 2, 3].map((item) => <div key={item} className="h-40 rounded-xl border border-line bg-white p-5"><div className="h-4 w-2/3 rounded bg-soft" /><div className="mt-4 h-3 w-1/3 rounded bg-soft" /><div className="mt-9 h-7 w-24 rounded bg-soft" /></div>)}
              {ready && visible.map((task) => (
                <article key={task.id} data-task-id={task.id} data-deadline={task.deadline} className={`task-card ${task.completed ? "task-completed" : ""}`}>
                  <div className="flex items-start gap-3.5">
                    {!isTeacher && <button disabled={busy} className={`task-checkbox mt-0.5 shrink-0 ${task.completed ? "checked" : ""}`} aria-label={`${task.completed ? "Вернуть в активные" : "Выполнить"}: ${task.title}`} aria-pressed={task.completed} onClick={() => toggleTask(task)}>{task.completed && <CheckIcon className="size-3.5" />}</button>}
                    <div className="min-w-0 flex-1"><div className="flex flex-wrap items-start justify-between gap-2"><h3 className={`task-title text-[14px] font-semibold leading-6 ${task.completed ? "text-muted line-through decoration-muted" : ""}`}>{task.title}</h3><span className={`priority priority-${task.priority}`}><span className="size-1 rounded-full bg-current" />{priorities[task.priority]}</span></div><div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted"><span>{task.subject}</span><span aria-hidden="true">•</span><span className="inline-flex items-center gap-1"><CalendarIcon className="size-3" /><time dateTime={task.deadline}>{formatDate(task.deadline)}</time></span></div>{task.description && <p className="mt-2.5 whitespace-pre-wrap break-words text-xs leading-5 text-muted">{task.description}</p>}</div>
                  </div>
                  {isTeacher && <TaskGroupProgress groups={task.groups} focusedGroupId={groupFilter} />}
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                    <span className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${task.completed ? "text-muted" : daysUntil(task.deadline, today) <= 1 ? "text-red-700" : "text-muted"}`}>{task.completed ? <CheckCircledIcon className="size-3.5" /> : <ClockIcon className="size-3.5" />}{task.completed ? "Выполнено" : deadlineLabel(task.deadline, today)}</span>
                    {isTeacher ? <div className="flex items-center gap-1"><button className="task-action text-muted" disabled={busy} onClick={() => openForm(task)}><Pencil1Icon />Изменить</button><button className="icon-button delete-button" aria-label={`Удалить: ${task.title}`} title="Удалить задание" disabled={busy} onClick={() => { setRequestError(""); setDeleting(task); }}><TrashIcon /></button></div> : <button disabled={busy} onClick={() => toggleTask(task)} className={`task-action ${task.completed ? "text-muted" : "text-accent"}`}><CheckIcon />{task.completed ? "Вернуть" : "Выполнить"}</button>}
                  </div>
                </article>
              ))}
              {ready && visible.length === 0 && <div className="rounded-xl border border-dashed border-line bg-white px-5 py-14 text-center">
                <span className="mx-auto mb-4 flex size-12 items-center justify-center rounded-xl bg-accent-soft text-accent"><FileTextIcon className="size-6" aria-hidden="true" /></span>
                <h3 className="font-semibold">{isTeacher ? groupFilter ? "У этой группы пока нет заданий" : "Пока нет публикаций" : filter === "completed" ? "Пока нет выполненных заданий" : filter === "active" && tasks.length ? "Все задания выполнены!" : "Пока нет заданий"}</h3>
                {isTeacher && groupFilter
                  ? <button type="button" className="secondary-button mt-4" onClick={() => setGroupFilter("")}>Показать задания всех групп</button>
                  : <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-muted">{isTeacher ? "Добавьте первое задание, чтобы студенты увидели его в списке." : filter === "completed" ? "Отметьте готовую работу — она появится здесь." : "Здесь появятся задания, опубликованные преподавателем."}</p>}
              </div>}
            </div>
            {ready && tasks.length > 0 && <p role="status" className="mt-4 text-center text-xs text-accent">Показано {visible.length} из {tasks.length} заданий</p>}
          </section>

          <aside className="grid gap-4 lg:pt-0" aria-label="Ближайшие дедлайны">
            <section className="rounded-xl border border-line bg-white p-5">
              <div className="flex items-center gap-2"><CalendarIcon className="size-4 text-accent" /><h2 className="text-sm font-semibold">На горизонте</h2></div><p className="mt-1.5 text-xs text-muted">Ближайшие задания, о которых стоит помнить</p>
              <div className="mt-5 grid gap-5">{upcoming.slice(0, 3).map((task) => <div key={task.id} className="flex items-start gap-3"><div className="flex w-10 shrink-0 flex-col items-center rounded-lg border border-line bg-background py-1.5"><span className="text-base font-semibold leading-5">{Number(task.deadline.slice(-2))}</span><span className="mt-0.5 text-[9px] uppercase text-muted">{new Date(`${task.deadline}T12:00:00`).toLocaleDateString("ru-RU", { month: "short" }).replace(".", "")}</span></div><div className="min-w-0"><h3 className="break-words text-xs font-medium leading-5">{task.title}</h3><p className="mt-0.5 break-words text-[10px] leading-4 text-muted">{task.subject}</p><span className={`mt-1 inline-block text-[10px] font-medium ${daysUntil(task.deadline, today) <= 1 ? "text-red-700" : "text-accent"}`}>{deadlineLabel(task.deadline, today)}</span></div></div>)}{ready && !upcoming.length && <p className="text-xs leading-6 text-muted">Предстоящих дедлайнов нет.{overdue > 0 ? " Проверьте просроченные задания в списке." : " Самое время выдохнуть."}</p>}{!ready && <div className="h-24 rounded-lg bg-soft" />}</div>
              {upcoming.length > 3 && <button className="mt-5 flex w-full items-center justify-between border-t border-line pt-4 text-xs font-medium text-accent" onClick={() => { setFilter("active"); setSort("asc"); document.getElementById("tasks-heading")?.scrollIntoView({ block: "start" }); }}>Все активные задания<ArrowRightIcon /></button>}
            </section>
            <section className="rounded-xl border border-accent/15 bg-accent-soft p-5"><span className="mb-3 flex size-8 items-center justify-center rounded-lg bg-white text-accent"><ReaderIcon className="size-4" /></span><h2 className="text-sm font-semibold">Большие цели — маленькими шагами</h2><p className="mt-2 text-xs leading-6 text-muted">Начните с одного задания. Отметьте его выполненным. Повторите. Вы справитесь.</p><div className="mt-4 h-px bg-accent/10" /><p className="mt-3 text-[10px] font-medium text-accent">Ваш темп. Ваш план.</p></section>
            <p className="px-2 text-center text-[10px] leading-5 text-muted">{isTeacher ? "Опубликованные задания видны студентам." : "Отметки выполнения видны только вам."}</p>
          </aside>
        </div>
      </main>
      <footer className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-2 border-t border-line px-5 py-5 text-[10px] text-muted sm:px-8"><span className="font-semibold">СтудПлан <span className="ml-2 font-normal">Сделано студентами для студентов</span></span><span>Учебный проект · Всё начинается с плана</span></footer>
      <div role="status" aria-live="polite" className={`save-notice ${notice ? "visible" : ""}`}>{notice && <><CheckCircledIcon className="size-4 shrink-0" />{notice}</>}</div>

      {form && <TaskForm task={form.task} groups={groups} busy={busy} requestError={requestError} onClose={closeDialog} onSave={(input) => submitTask(input, form.task)} />}
      {deleting && <Modal title="Удалить задание?" onClose={closeDialog}><p className="mt-4 break-words text-sm leading-6 text-muted">«{deleting.title}» будет удалено. Это действие нельзя отменить.</p>{requestError && <p className="mt-3 text-sm text-red-700" role="alert">{requestError}</p>}<div className="mt-6 flex justify-end gap-3"><button className="secondary-button" autoFocus disabled={busy} onClick={closeDialog}>Отмена</button><button className="danger-button" disabled={busy} onClick={() => removeTask(deleting)}>{busy ? "Удаляем…" : "Удалить задание"}</button></div></Modal>}
    </div>
  );
}
