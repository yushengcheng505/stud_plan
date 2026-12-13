"use client";

import Link from "next/link";
import { useId, useState, type FormEvent } from "react";
import { listGroups } from "./group-api";
import { addMaterial, createDiscipline, getDiscipline, listDisciplines, publishQuiz, type Material, type QuizInput } from "./learning-api";
import { useLearningData, useLearningWrite } from "./learning-state";
import type { MessageKey } from "./messages";
import { usePreferences } from "./preferences";
import { dateKey, formatDate } from "./tasks";

type Mode = { teacher: boolean; expire: () => void };

export function LearningError({ error }: { error?: MessageKey }) {
  const { t } = usePreferences();
  return error ? <p role="alert" className="rounded-lg border border-danger-line bg-danger-surface p-3 text-sm text-danger">{t(error)}</p> : null;
}

export function LearningLoading({ error, retry }: { error?: MessageKey; retry: () => void }) {
  const { t } = usePreferences();
  return error ? <div className="grid justify-items-start gap-3"><LearningError error={error} /><button className="secondary-button min-h-11" onClick={retry}>{t("retry")}</button></div> : <p role="status" className="text-sm text-muted">{t("learningLoading")}</p>;
}

export function DisciplineCatalog({ teacher, expire }: Mode) {
  const { t } = usePreferences();
  const { data, error, setData, retry } = useLearningData(async (signal) => {
    const [disciplines, groups] = await Promise.all([listDisciplines(signal), teacher ? listGroups(signal) : Promise.resolve([])]);
    return { disciplines, groups };
  }, expire);
  const create = useLearningWrite(expire);
  const [open, setOpen] = useState(false);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = new FormData(event.currentTarget);
    const name = String(input.get("name") ?? "").trim();
    const groupIds = input.getAll("group").map(String);
    if (!name || !groupIds.length) return create.setError("invalidLearningInput");
    void create.write(async () => {
      const discipline = await createDiscipline({ name, groupIds });
      setData((current) => current && ({ ...current, disciplines: [...current.disciplines, discipline] }));
      setOpen(false);
    });
  }

  return <div className="grid gap-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-3xl font-semibold tracking-tight">{t("myDisciplines")}</h1><p className="mt-2 text-sm text-muted">{t("disciplinesHint")}</p></div>
      {teacher && !!data?.groups.length && <button className="primary-button min-h-11" type="button" aria-expanded={open} aria-controls="create-discipline" onClick={() => { create.setError(undefined); setOpen(!open); }}>{t(open ? "cancel" : "createDiscipline")}</button>}
    </div>
    {!data ? <LearningLoading error={error} retry={retry} /> : <>
      {teacher && !data.groups.length && <p className="task-card text-sm text-muted"><Link href="/" className="font-medium text-accent underline underline-offset-4">{t("createGroupFirst")}</Link></p>}
      {open && <form id="create-discipline" className="task-card grid gap-4" onSubmit={submit} aria-busy={create.busy}>
        <fieldset disabled={create.busy} className="grid gap-3">
          <label className="form-field max-w-lg">{t("disciplineName")}<input name="name" required maxLength={80} /></label>
          <fieldset><legend className="text-sm font-medium">{t("groups")}</legend><p className="mt-1 text-sm text-muted">{t("disciplineGroupsHint")}</p><div className="mt-2 flex flex-wrap gap-2">
            {data.groups.map((group) => <label key={group.id} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-line px-3 text-sm"><input type="checkbox" name="group" value={group.id} defaultChecked={data.groups.length === 1} className="accent-accent" />{group.name}</label>)}
          </div></fieldset>
        </fieldset>
        <LearningError error={create.error} />
        <button className="primary-button min-h-11 justify-self-start" disabled={create.busy}>{t(create.busy ? "saving" : "createDiscipline")}</button>
      </form>}
      {data.disciplines.length ? <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{data.disciplines.map((discipline) => <li key={discipline.id}>
        <Link className="task-card block h-full hover:border-accent" href={`/disciplines/${discipline.id}`}><h2 className="break-words text-lg font-semibold">{discipline.name}</h2><p className="mt-2 break-words text-sm text-muted">{t("teacher")}: {discipline.teacher}</p>{!!discipline.groups.length && <p className="mt-1 break-words text-sm text-muted">{discipline.groups.map(({ name }) => name).join(" · ")}</p>}</Link>
      </li>)}</ul> : <p className="task-card text-sm text-muted">{t("noDisciplines")}</p>}
    </>}
  </div>;
}

function MaterialForm({ id, expire, onAdded }: { id: string; expire: () => void; onAdded: (material: Material) => void }) {
  const { t } = usePreferences();
  const { write, busy, error, setError } = useLearningWrite(expire);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = (key: string) => String(form.get(key) ?? "").trim();
    if (!value("body") && !value("url")) return setError("invalidLearningInput");
    void write(async () => onAdded(await addMaterial(id, { topic: value("topic"), title: value("title"), body: value("body") || undefined, url: value("url") || undefined })));
  }
  return <form onSubmit={submit} className="task-card mt-3 grid gap-4" aria-busy={busy}>
    <fieldset disabled={busy} className="grid gap-3">
      <div className="grid gap-3 sm:grid-cols-2"><label className="form-field">{t("materialTopic")}<input name="topic" required maxLength={100} /></label><label className="form-field">{t("materialTitle")}<input name="title" required maxLength={140} /></label></div>
      <p className="text-sm text-muted">{t("materialHint")}</p>
      <label className="form-field">{t("materialText")}<textarea name="body" rows={4} maxLength={4000} /></label>
      <label className="form-field">{t("materialLink")}<input name="url" type="url" maxLength={1000} placeholder="https://" /></label>
    </fieldset>
    <LearningError error={error} /><button className="primary-button min-h-11 justify-self-start" disabled={busy}>{t(busy ? "saving" : "addMaterial")}</button>
  </form>;
}

function QuizEditor({ expire, onSave }: { expire: () => void; onSave: (quiz: QuizInput) => Promise<void> }) {
  const { t } = usePreferences();
  const editorId = useId();
  const { write, busy, error, setError } = useLearningWrite(expire);
  const [questions, setQuestions] = useState([0]);
  const [nextId, setNextId] = useState(1);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = (key: string) => String(form.get(key) ?? "").trim();
    const input = questions.map((key) => ({ prompt: value(`prompt-${key}`), options: [value(`a-${key}`), value(`b-${key}`)], correct: Number(value(`correct-${key}`)) }));
    if (!value("title") || input.some(({ prompt, options }) => !prompt || !options[0] || !options[1] || options[0] === options[1])) return setError("invalidLearningInput");
    void write(() => onSave({ title: value("title"), deadline: value("deadline"), questions: input }));
  }
  return <form onSubmit={submit} className="task-card mt-3 grid gap-4" aria-busy={busy}>
    <fieldset disabled={busy} className="grid min-w-0 gap-4">
      <p className="text-sm text-muted">{t("quizEditorHint")}</p>
      <div className="grid gap-3 sm:grid-cols-[1fr_13rem]"><label className="form-field">{t("quizTitle")}<input name="title" required maxLength={140} /></label><label className="form-field">{t("dueDate")}<input type="date" name="deadline" defaultValue={dateKey()} min="0001-01-01" max="9999-12-31" required /></label></div>
      {questions.map((key, index) => <fieldset key={key} className="grid min-w-0 gap-3 rounded-lg border border-line p-3">
        <legend className="px-1 text-sm font-semibold">{t("questionNumber", { count: index + 1 })}</legend>
        <label className="form-field">{t("questionText")}<textarea rows={2} name={`prompt-${key}`} required maxLength={500} /></label>
        <div className="grid gap-3 sm:grid-cols-2"><label className="form-field">{t("optionNumber", { count: 1 })}<input name={`a-${key}`} required maxLength={240} /></label><label className="form-field">{t("optionNumber", { count: 2 })}<input name={`b-${key}`} required maxLength={240} /></label></div>
        <div className="flex flex-wrap items-end justify-between gap-3"><label className="form-field" htmlFor={`${editorId}-${key}`}>{t("correctOption")}<select id={`${editorId}-${key}`} name={`correct-${key}`} required defaultValue=""><option value="" disabled>—</option><option value="0">{t("optionNumber", { count: 1 })}</option><option value="1">{t("optionNumber", { count: 2 })}</option></select></label>
          {questions.length > 1 && <button type="button" className="secondary-button min-h-11" onClick={() => setQuestions((items) => items.filter((item) => item !== key))}>{t("removeQuestion", { count: index + 1 })}</button>}
        </div>
      </fieldset>)}
      {questions.length < 10 && <button type="button" className="secondary-button min-h-11 justify-self-start" onClick={() => { setQuestions([...questions, nextId]); setNextId(nextId + 1); }}>{t("addQuestion")}</button>}
    </fieldset>
    <LearningError error={error} /><button className="primary-button min-h-11 justify-self-start" disabled={busy}>{t(busy ? "saving" : "publishQuiz")}</button>
  </form>;
}

export function DisciplineScreen({ id, teacher, expire }: Mode & { id: string }) {
  const { t, language } = usePreferences();
  const { data, setData, error, retry } = useLearningData((signal) => getDiscipline(id, signal), expire);
  const [editor, setEditor] = useState<"material" | "quiz" | null>(null);
  if (!data) return <LearningLoading error={error} retry={retry} />;
  const byTopic = new Map<string, Material[]>();
  for (const material of data.materials) byTopic.set(material.topic, [...(byTopic.get(material.topic) ?? []), material]);
  const activities = [...data.tasks.map((task) => ({ ...task, quiz: false })), ...data.quizzes.map((quiz) => ({ ...quiz, quiz: true }))].sort((a, b) => a.deadline.localeCompare(b.deadline));

  return <div className="grid gap-7">
    <header><h1 className="break-words text-3xl font-semibold tracking-tight">{data.name}</h1><p className="mt-2 break-words text-sm text-muted">{t("teacher")}: {data.teacher}{data.groups.length ? ` · ${data.groups.map(({ name }) => name).join(" · ")}` : ""}</p></header>
    <section aria-labelledby="materials-heading">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 id="materials-heading" className="text-xl font-semibold">{t("materials")}</h2>{teacher && <button type="button" className="secondary-button min-h-11" aria-expanded={editor === "material"} onClick={() => setEditor(editor === "material" ? null : "material")}>{t(editor === "material" ? "cancel" : "addMaterial")}</button>}</div>
      {editor === "material" && <MaterialForm id={id} expire={expire} onAdded={(material) => { setData({ ...data, materials: [...data.materials, material] }); setEditor(null); }} />}
      {byTopic.size ? <div className="mt-3 grid gap-3">{Array.from(byTopic, ([topic, materials]) => <section key={topic} className="task-card"><h3 className="break-words text-base font-semibold">{topic}</h3><ul className="mt-2 divide-y divide-line">{materials.map((material) => <li key={material.id} className="py-2">
        <details><summary className="min-h-11 cursor-pointer break-words py-3 text-sm font-medium text-accent">{material.title}</summary>
          {material.body && <p className="max-w-[70ch] whitespace-pre-wrap text-sm leading-6 [overflow-wrap:anywhere]">{material.body}</p>}
          {material.url && <a className="inline-flex min-h-11 items-center text-sm font-medium text-accent underline underline-offset-4" href={material.url} target="_blank" rel="noreferrer">{t("openMaterial", { title: material.title })}</a>}
        </details>
      </li>)}</ul></section>)}</div> : <p className="task-card mt-3 text-sm text-muted">{t("noMaterials")}</p>}
    </section>
    <section aria-labelledby="activities-heading">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 id="activities-heading" className="text-xl font-semibold">{t("activities")}</h2>{teacher && <button type="button" className="primary-button min-h-11" aria-expanded={editor === "quiz"} onClick={() => setEditor(editor === "quiz" ? null : "quiz")}>{t(editor === "quiz" ? "cancel" : "newQuiz")}</button>}</div>
      {editor === "quiz" && <QuizEditor expire={expire} onSave={async (input) => { const quiz = await publishQuiz(id, input); setData({ ...data, quizzes: [...data.quizzes, quiz] }); setEditor(null); }} />}
      {activities.length ? <ul className="mt-3 grid gap-2">{activities.map((activity) => <li key={activity.id}><Link className="task-card flex flex-wrap items-center justify-between gap-2 hover:border-accent" href={activity.quiz ? `/quizzes/${activity.id}` : `/#task-${activity.id}`}>
        <span className="min-w-0 break-words font-medium text-accent">{activity.title}</span><span className="text-sm text-muted">{activity.quiz && `${t("quiz")} · `}<time dateTime={activity.deadline}>{formatDate(activity.deadline, language)}</time>{activity.completed && ` · ${t(activity.quiz ? "quizSubmitted" : "completed")}`}</span>
      </Link></li>)}</ul> : <p className="task-card mt-3 text-sm text-muted">{t("noActivities")}</p>}
    </section>
  </div>;
}
