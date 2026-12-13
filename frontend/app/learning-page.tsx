"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { apiErrorKey } from "./api-error";
import { currentUser, logout, SessionExpiredError, type SessionUser } from "./auth-api";
import { AuthForm } from "./auth-form";
import { DisciplineCatalog, DisciplineScreen } from "./discipline-view";
import { LearningNav } from "./learning-nav";
import { type MessageKey } from "./messages";
import { PreferenceControls, usePreferences } from "./preferences";
import { QuizScreen } from "./quiz-view";

type Props = { kind: "disciplines" } | { kind: "discipline" | "quiz"; id: string };

export function LearningPage(props: Props) {
  const { t } = usePreferences();
  const [user, setUser] = useState<SessionUser | null>();
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState<MessageKey>();
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    currentUser(controller.signal).then(
      (account) => { if (!controller.signal.aborted) setUser(account); },
      () => { if (!controller.signal.aborted) setError("sessionFailed"); },
    );
    return () => controller.abort();
  }, [retry]);

  if (user === undefined) return <main className="grid min-h-dvh place-items-center p-5">
    {error ? <div className="grid justify-items-center gap-4"><p role="alert">{t(error)}</p><button className="secondary-button" onClick={() => { setError(undefined); setRetry((n) => n + 1); }}>{t("retry")}</button></div> : <p role="status">{t("checkingSession")}</p>}
  </main>;
  if (!user) return <AuthForm onAuthenticated={setUser} />;

  function onError(error: unknown, setLocal: (key: MessageKey | undefined) => void) {
    if (error instanceof SessionExpiredError) setUser(null);
    else setLocal(apiErrorKey(error));
  }

  async function signOut() {
    setSigningOut(true);
    setError(undefined);
    try { await logout(); setUser(null); }
    catch (failure) { onError(failure, setError); }
    finally { setSigningOut(false); }
  }

  return <>
    <header className="border-b border-line bg-surface"><div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-3 px-5 py-5 sm:px-8">
      <Link href="/" className="text-xl font-bold tracking-tight">{t("brandFirst")}<span className="text-accent">{t("brandLast")}</span></Link>
      <PreferenceControls className="w-full sm:w-auto">
        <button className="secondary-button min-h-11 shrink-0" disabled={signingOut} onClick={() => void signOut()}>{t("signOut")}</button>
      </PreferenceControls>
    </div></header>
    <main className="mx-auto w-full max-w-[1200px] px-5 pb-12 pt-7 sm:px-8">
      <LearningNav section="disciplines" />
      {error && <p role="alert" className="mt-4 text-sm text-danger">{t(error)}</p>}
      <div className="mt-7">
        {props.kind === "disciplines" ? <DisciplineCatalog key={user.id} teacher={user.role === "TEACHER"} expire={() => setUser(null)} />
          : props.kind === "discipline" ? <DisciplineScreen key={`${user.id}:${props.id}`} id={props.id} teacher={user.role === "TEACHER"} expire={() => setUser(null)} />
            : <QuizScreen key={`${user.id}:${props.id}`} id={props.id} expire={() => setUser(null)} />}
      </div>
    </main>
  </>;
}
