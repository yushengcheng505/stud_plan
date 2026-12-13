import { LearningPage } from "../../learning-page";

export default async function DisciplinePage({ params }: PageProps<"/disciplines/[id]">) {
  return <LearningPage kind="discipline" id={(await params).id} />;
}
