import type { FormEvent } from "react";
import type { Group } from "./group-api";
import { usePreferences } from "./preferences";

export function GroupPanel({ groups, teacher, busy, onSubmit, onShare }: { groups: Group[]; teacher: boolean; busy: boolean; onSubmit: (value: string) => void; onShare: (id: string, login: string) => void }) {
  const { t } = usePreferences();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = String(new FormData(event.currentTarget).get("group-input") ?? "").trim();
    if (value) onSubmit(value);
  }

  return (
    <section className="mb-8 rounded-xl border border-line bg-surface p-5" aria-labelledby="groups-heading">
      <h2 id="groups-heading" className="text-sm font-semibold">{t(teacher ? "groups" : "myGroup")}</h2>
      {teacher && groups.length > 0 && <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {groups.map((group) => <li key={group.id} className="min-w-0 rounded-lg border border-line px-3 py-2.5 text-xs">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1"><strong className="break-words [overflow-wrap:anywhere]">{group.name}</strong><span className="text-muted">{t("studentCount", { count: group.studentCount ?? 0 })}</span></div>
          <div className="mt-1.5 text-muted">{t("inviteCode")}: <code className="select-all font-semibold tracking-wide text-accent">{group.inviteCode}</code></div>
          {group.owner ? <>
            {!!group.teachers?.length && <p className="mt-2 break-words text-muted">{t("coTeachers", { list: group.teachers.join(", ") })}</p>}
            <details className="mt-1"><summary className="min-h-11 cursor-pointer py-3 font-medium text-accent">{t("shareGroup")}</summary>
              <form key={group.teachers?.length} className="grid gap-2 pb-2" onSubmit={(event) => { event.preventDefault(); const login = String(new FormData(event.currentTarget).get("login") ?? "").trim(); if (login) onShare(group.id, login); }}>
                <label className="form-field">{t("teacherLoginLabel")}<input name="login" minLength={3} maxLength={32} autoCapitalize="none" disabled={busy} required /></label>
                <button className="secondary-button min-h-11 justify-self-start" disabled={busy}>{t("shareGroup")}</button>
              </form>
            </details>
          </> : <p className="mt-2 text-muted">{t("sharedGroup")}</p>}
        </li>)}
      </ul>}
      {!teacher && groups[0] && <p className="mt-2 break-words text-sm text-accent">{groups[0].name}</p>}
      {(teacher || !groups.length) && <>
        <p className="mt-2 text-xs leading-5 text-muted">{t(teacher ? "groupCreateHint" : "groupJoinHint")}</p>
        <form key={teacher ? groups.length : "join"} className="mt-3 flex flex-wrap items-end gap-3" onSubmit={submit} aria-busy={busy}>
          <label className="form-field w-full sm:max-w-64">{t(teacher ? "groupName" : "inviteCode")}
            <input name="group-input" required maxLength={teacher ? 80 : 12} minLength={teacher ? 1 : 12} pattern={teacher ? ".*\\S.*" : "[0-9a-fA-F]{12}"} placeholder={t(teacher ? "groupExample" : "codeExample")} autoComplete="off" autoCapitalize={teacher ? "sentences" : "characters"} spellCheck={teacher} disabled={busy} />
          </label>
          <button type="submit" className="secondary-button" disabled={busy}>{t(teacher ? "createGroup" : "joinGroup")}</button>
        </form>
      </>}
    </section>
  );
}
