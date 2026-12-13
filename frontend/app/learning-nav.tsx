"use client";

import Link from "next/link";
import { usePreferences } from "./preferences";

export function LearningNav({ section }: { section: "home" | "disciplines" }) {
  const { t } = usePreferences();
  return <nav aria-label={t("pageTitle")} className="flex flex-wrap gap-2">
    <Link href="/" aria-current={section === "home" ? "page" : undefined} className="secondary-button min-h-11 aria-[current=page]:border-accent aria-[current=page]:text-accent">{t("dashboard")}</Link>
    <Link href="/disciplines" aria-current={section === "disciplines" ? "location" : undefined} className="secondary-button min-h-11 aria-[current=location]:border-accent aria-[current=location]:text-accent">{t("myDisciplines")}</Link>
  </nav>;
}
