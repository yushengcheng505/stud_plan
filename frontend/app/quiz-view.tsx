"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { LearningError, LearningLoading } from "./discipline-view";
import { getQuiz, saveQuizAnswers, submitQuiz, type QuizDetail } from "./learning-api";
import { useLearningData, useLearningWrite } from "./learning-state";
import { usePreferences } from "./preferences";
import { formatDate } from "./tasks";

export function QuizScreen({ id, expire }: { id: string; expire: () => void }) {
  const { language, t } = usePreferences();
  const { data, error, retry } = useLearningData((signal) => getQuiz(id, signal), expire);
  if (!data) return <LearningLoading error={error} retry={retry} />;
  return <div className="grid max-w-3xl gap-5">
    <header>
      <Link href={`/disciplines/${data.disciplineId}`} className="inline-flex min-h-11 items-center font-medium text-accent underline underline-offset-4">{data.subject}</Link>
      <h1 className="break-words text-3xl font-semibold tracking-tight">{data.title}</h1>
      <p className="mt-2 text-sm text-muted">{t("dueDate")}: <time dateTime={data.deadline}>{formatDate(data.deadline, language)}</time></p>
    </header>
    {data.role === "TEACHER" ? <section className="task-card"><h2 className="text-lg font-semibold">{t("viewResults")}</h2>
      {data.results.length ? <ul className="mt-3 divide-y divide-line">{data.results.map(({ login, score }) => <li key={login} className="flex flex-wrap items-center justify-between gap-2 py-3"><span className="break-words">{login}</span><span className="text-sm text-muted">{t("quizScore", { score, total: data.total })}</span></li>)}</ul> : <p className="mt-2 text-sm text-muted">{t("noResults")}</p>}
    </section> : <QuizAttemptView data={data} expire={expire} />}
  </div>;
}

function QuizAttemptView({ data, expire }: { data: Extract<QuizDetail, { role: "STUDENT" }>; expire: () => void }) {
  const { t } = usePreferences();
  const { write, busy, error, setError } = useLearningWrite(expire);
  const [attempt, setAttempt] = useState(data.attempt);
  const [current, setCurrent] = useState(0);
  const [review, setReview] = useState(false);
  const [saved, setSaved] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const unanswered = attempt.answers.flatMap((answer, index) => answer < 0 ? [index + 1] : []);
  const total = data.questions.length;

  function navigate(index: number, nextReview = false) {
    setCurrent(index);
    setReview(nextReview);
    setSaved(false);
    setError(undefined);
    heading.current?.focus();
  }

  if (attempt.submitted) return <section className="task-card" role="status"><h2 className="text-lg font-semibold">{t("quizSubmitted")}</h2><p className="mt-2 text-accent">{t("quizScore", { score: attempt.score ?? 0, total })}</p><Link href="/" className="secondary-button mt-4 min-h-11">{t("dashboard")}</Link></section>;

  return <section className="task-card grid gap-4" aria-busy={busy}>
    <div className="grid gap-2">
      <h2 ref={heading} tabIndex={-1} className="text-lg font-semibold">{t(review ? "reviewAnswers" : "questionNumber", { count: current + 1 })}</h2>
      <p className="text-sm text-muted">{t("answersProgress", { count: total - unanswered.length, total })}</p>
      <progress value={total - unanswered.length} max={total} aria-label={t("answersProgress", { count: total - unanswered.length, total })} className="h-2 w-full accent-accent" />
    </div>
    {review ? <div className="grid gap-3">
      <p className="text-sm font-medium">{unanswered.length ? t("unansweredQuestions", { questions: unanswered.join(", ") }) : t("allAnswered")}</p>
      <p className="text-sm text-muted">{t("submitHint")}</p>
      <div className="flex flex-wrap gap-2"><button className="secondary-button min-h-11" disabled={busy} onClick={() => navigate(unanswered.length ? unanswered[0] - 1 : current)}>{t("backToQuestions")}</button>
        <button className="primary-button min-h-11" disabled={busy} onClick={() => void write(async () => setAttempt(await submitQuiz(data.id, attempt.answers)))}>{t(busy ? "saving" : "submitQuiz")}</button></div>
    </div> : <>
      <fieldset className="grid min-w-0 gap-2" disabled={busy}>
        <legend className="mb-2 break-words font-medium">{data.questions[current].prompt}</legend>
        {data.questions[current].options.map((option, index) => <label key={index} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-line px-3 py-2 has-checked:border-accent has-checked:bg-accent-soft">
          <input type="radio" name="answer" value={index} className="shrink-0 accent-accent" checked={attempt.answers[current] === index} onChange={() => {
            if (busy) return;
            const previous = attempt;
            const answers = attempt.answers.map((answer, question) => question === current ? index : answer);
            setAttempt({ ...previous, answers });
            setSaved(false);
            void write(async () => {
              try { setAttempt(await saveQuizAnswers(data.id, answers)); setSaved(true); }
              catch (failure) { setAttempt(previous); throw failure; }
            });
          }} /><span className="min-w-0 break-words text-sm">{option}</span>
        </label>)}
      </fieldset>
      <p role="status" className="min-h-5 text-sm text-muted">{busy ? t("saving") : saved ? t("answersSaved") : ""}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="secondary-button min-h-11" disabled={busy || current === 0} onClick={() => navigate(current - 1)}>{t("previousQuestion")}</button>
        {current + 1 < total && <button type="button" className="secondary-button min-h-11" disabled={busy} onClick={() => navigate(current + 1)}>{t("nextQuestion")}</button>}
        <button type="button" className="primary-button min-h-11" disabled={busy} onClick={() => navigate(current, true)}>{t("reviewAnswers")}</button>
      </div>
    </>}
    <LearningError error={error} />
  </section>;
}
