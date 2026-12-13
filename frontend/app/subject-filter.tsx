import { ChevronLeftIcon, ChevronRightIcon } from "@radix-ui/react-icons";
import { usePreferences } from "./preferences";
import type { listSubjects } from "./tasks";

export function SubjectFilter({ subjects, value, disabled, onChange }: {
  subjects: ReturnType<typeof listSubjects>;
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const { t } = usePreferences();
  const options = [{ value: "", label: t("allSubjects") }, ...subjects];
  const index = options.findIndex((option) => option.value === value);
  const previous = options[index - 1];
  const next = options[index + 1];

  return (
    <div className="w-full min-w-0 sm:w-72">
      <label className="mb-2 block text-xs font-medium" htmlFor="subject-filter">{t("filterBySubject")}</label>
      <div className="flex min-w-0 items-stretch gap-2">
        <button type="button" className="secondary-button size-11 shrink-0 px-0 disabled:cursor-default" disabled={disabled || !previous} onClick={() => previous && onChange(previous.value)} aria-label={t("previousSubject")} title={t("previousSubject")}><ChevronLeftIcon aria-hidden="true" /></button>
        <div className="form-field min-w-0 flex-1">
          <select id="subject-filter" className="min-h-11 truncate disabled:cursor-default disabled:opacity-60" value={value} disabled={disabled || !subjects.length} onChange={(event) => onChange(event.target.value)}>
            {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </div>
        <button type="button" className="secondary-button size-11 shrink-0 px-0 disabled:cursor-default" disabled={disabled || !next} onClick={() => next && onChange(next.value)} aria-label={t("nextSubject")} title={t("nextSubject")}><ChevronRightIcon aria-hidden="true" /></button>
      </div>
    </div>
  );
}
