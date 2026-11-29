import type { FormEvent } from "react";
import type { Group } from "./group-api";

export function GroupPanel({ groups, teacher, busy, onSubmit }: { groups: Group[]; teacher: boolean; busy: boolean; onSubmit: (value: string) => void }) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = String(new FormData(event.currentTarget).get("group-input") ?? "").trim();
    if (value) onSubmit(value);
  }

  return (
    <section className="mb-8 rounded-xl border border-line bg-white p-5" aria-labelledby="groups-heading">
      <h2 id="groups-heading" className="text-sm font-semibold">{teacher ? "Учебные группы" : "Моя группа"}</h2>
      {teacher && groups.length > 0 && <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {groups.map((group) => <li key={group.id} className="min-w-0 rounded-lg border border-line px-3 py-2.5 text-xs"><div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1"><strong className="break-words [overflow-wrap:anywhere]">{group.name}</strong><span className="text-muted">Студентов: {group.studentCount ?? 0}</span></div><div className="mt-1.5 text-muted">Код: <code className="select-all font-semibold tracking-wide text-accent">{group.inviteCode}</code></div></li>)}
      </ul>}
      {!teacher && groups[0] && <p className="mt-2 break-words text-sm text-accent">{groups[0].name}</p>}
      {(teacher || !groups.length) && <>
        <p className="mt-2 text-xs leading-5 text-muted">{teacher ? "Создайте группу и передайте её код студентам." : "Введите код от преподавателя, чтобы увидеть задания. В этой версии можно вступить в одну группу."}</p>
        <form key={teacher ? groups.length : "join"} className="mt-3 flex flex-wrap items-end gap-3" onSubmit={submit} aria-busy={busy}>
          <label className="form-field w-full sm:max-w-64">{teacher ? "Название группы" : "Код приглашения"}
            <input name="group-input" required maxLength={teacher ? 80 : 12} minLength={teacher ? 1 : 12} pattern={teacher ? ".*\\S.*" : "[0-9a-fA-F]{12}"} placeholder={teacher ? "Например, ИВТ-21" : "12 символов"} autoComplete="off" autoCapitalize={teacher ? "sentences" : "characters"} spellCheck={teacher} disabled={busy} />
          </label>
          <button type="submit" className="secondary-button" disabled={busy}>{teacher ? "Создать группу" : "Вступить в группу"}</button>
        </form>
      </>}
    </section>
  );
}
