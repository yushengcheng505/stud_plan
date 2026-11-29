import { useRef, useState, type FormEvent } from "react";
import { ReaderIcon } from "@radix-ui/react-icons";
import { apiErrorKey } from "./api-error";
import { authenticate, type SessionUser } from "./auth-api";
import type { MessageKey } from "./messages";
import { PreferenceControls, usePreferences } from "./preferences";

export function AuthForm({ onAuthenticated }: { onAuthenticated: (user: SessionUser) => void }) {
  const { t } = usePreferences();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [error, setError] = useState<MessageKey | null>(null);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const registering = mode === "register";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    const data = new FormData(event.currentTarget);
    pending.current = true;
    setBusy(true);
    setError(null);
    try {
      onAuthenticated(await authenticate(mode, { login: String(data.get("login")), password: String(data.get("password")) }));
    } catch (error) {
      setError(apiErrorKey(error));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center px-5 py-10">
      <section className="w-full max-w-sm rounded-xl border border-line bg-surface p-6 sm:p-8" aria-labelledby="auth-title">
        <div className="mb-6 flex items-center gap-3 text-xl font-bold tracking-tight">
          <span className="flex size-10 items-center justify-center rounded-xl bg-accent text-on-accent"><ReaderIcon className="size-6" aria-hidden="true" /></span>
          <span>{t("brandFirst")}<span className="text-accent">{t("brandLast")}</span></span>
        </div>
        <h1 id="auth-title" className="text-xl font-semibold">{t(registering ? "registerTitle" : "loginTitle")}</h1>
        <p className="mt-2 text-sm leading-6 text-muted">{t(registering ? "registerHint" : "loginHint")}</p>
        <form key={mode} className="mt-5" onSubmit={submit} aria-busy={busy}>
          <fieldset disabled={busy} className="grid min-w-0 gap-4">
            <label className="form-field">{t("username")}
              <input name="login" autoComplete="username" autoCapitalize="none" spellCheck={false} required minLength={3} maxLength={32} pattern={"[a-zA-Z0-9._\\-]{3,32}"} aria-describedby={registering ? "login-help" : undefined} />
              {registering && <span id="login-help" className="text-xs font-normal text-muted">{t("usernameHint")}</span>}
            </label>
            <label className="form-field">{t("password")}
              <input name="password" type="password" autoComplete={registering ? "new-password" : "current-password"} required minLength={8} maxLength={128} aria-describedby={registering ? "password-help" : undefined} />
              {registering && <span id="password-help" className="text-xs font-normal text-muted">{t("passwordHint")}</span>}
            </label>
            {error && <p role="alert" className="text-sm text-danger">{t(error)}</p>}
            <button type="submit" className="primary-button">{t(busy ? "wait" : registering ? "createAccount" : "signIn")}</button>
          </fieldset>
        </form>
        <button type="button" disabled={busy} className="mt-4 min-h-10 text-sm font-medium text-accent underline underline-offset-4" onClick={() => { setError(null); setMode(registering ? "login" : "register"); }}>
          {t(registering ? "alreadyRegistered" : "registerAsStudent")}
        </button>
        <PreferenceControls className="mt-4 border-t border-line pt-4" />
      </section>
    </main>
  );
}
