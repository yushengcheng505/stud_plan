import { LearningPage } from "../../learning-page";

export default async function QuizPage({ params }: PageProps<"/quizzes/[id]">) {
  return <LearningPage kind="quiz" id={(await params).id} />;
}
