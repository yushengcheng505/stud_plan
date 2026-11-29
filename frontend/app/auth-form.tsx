import { useRef, useState, type FormEvent } from "react";
import { ReaderIcon } from "@radix-ui/react-icons";
import { authenticate, type SessionUser } from "./auth-api";

export function AuthForm({ onAuthenticated }: { onAuthenticated: (user: SessionUser) => void }) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const registering = mode === "register";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    const data = new FormData(event.currentTarget);
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      onAuthenticated(await authenticate(mode, { login: String(data.get("login")), password: String(data.get("password")) }));
    } catch (error) {
      setError(error instanceof Error && !(error instanceof TypeError) ? error.message : "Не удалось связаться с сервером. Попробуйте ещё раз.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center px-5 py-10">
      <section className="w-full max-w-sm rounded-xl border border-line bg-white p-6 sm:p-8" aria-labelledby="auth-title">
        <div className="mb-6 flex items-center gap-3 text-xl font-bold tracking-tight">
          <span className="flex size-10 items-center justify-center rounded-xl bg-accent text-white"><ReaderIcon className="size-6" aria-hidden="true" /></span>
          <span>Студ<span className="text-accent">План</span></span>
        </div>
        <h1 id="auth-title" className="text-xl font-semibold">{registering ? "Регистрация студента" : "Вход в СтудПлан"}</h1>
        <p className="mt-2 text-sm leading-6 text-muted">{registering ? "Придумайте логин и пароль для доступа к заданиям." : "Войдите как студент или преподаватель."}</p>
        <form key={mode} className="mt-5" onSubmit={submit} aria-busy={busy}>
          <fieldset disabled={busy} className="grid min-w-0 gap-4">
            <label className="form-field">Логин
              <input name="login" autoComplete="username" autoCapitalize="none" spellCheck={false} required minLength={3} maxLength={32} pattern={"[a-zA-Z0-9._\\-]{3,32}"} aria-describedby={registering ? "login-help" : undefined} />
              {registering && <span id="login-help" className="text-xs font-normal text-muted">3–32 символа: латинские буквы, цифры, точка, дефис или подчёркивание.</span>}
            </label>
            <label className="form-field">Пароль
              <input name="password" type="password" autoComplete={registering ? "new-password" : "current-password"} required minLength={8} maxLength={128} aria-describedby={registering ? "password-help" : undefined} />
              {registering && <span id="password-help" className="text-xs font-normal text-muted">Не меньше 8 символов.</span>}
            </label>
            {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
            <button type="submit" className="primary-button">{busy ? "Подождите…" : registering ? "Создать аккаунт" : "Войти"}</button>
          </fieldset>
        </form>
        <button type="button" disabled={busy} className="mt-4 min-h-10 text-sm font-medium text-accent underline underline-offset-4" onClick={() => { setError(""); setMode(registering ? "login" : "register"); }}>
          {registering ? "Уже есть аккаунт? Войти" : "Зарегистрироваться как студент"}
        </button>
      </section>
    </main>
  );
}
