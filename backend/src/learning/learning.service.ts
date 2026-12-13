import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { SessionUser } from '../auth/auth.service';
import { Prisma, type QuizAttempt } from '../generated/prisma/client';
import { groupsTaughtBy } from '../groups/group-access';
import { PrismaService } from '../prisma.service';
import type { CreateDisciplineDto, CreateMaterialDto, CreateQuizDto, QuizQuestionDto } from './learning.dto';

const disciplineSelect = {
  id: true,
  name: true,
  teacher: { select: { login: true } },
  groups: { select: { group: { select: { id: true, name: true } } }, orderBy: { group: { name: 'asc' } } },
} satisfies Prisma.DisciplineSelect;

function visibleDiscipline(user: SessionUser): Prisma.DisciplineWhereInput {
  return user.role === 'TEACHER' ? { teacherId: user.id } : { groups: { some: { group: { students: { some: { id: user.id } } } } } };
}

function serializeDiscipline(row: Prisma.DisciplineGetPayload<{ select: typeof disciplineSelect }>, isTeacher: boolean) {
  return { id: row.id, name: row.name, teacher: row.teacher.login, groups: isTeacher ? row.groups.map(({ group }) => group) : [] };
}

function quizSelect(user: SessionUser) {
  return {
    id: true, title: true, deadline: true,
    discipline: { select: { id: true, name: true } },
    attempts: { where: { studentId: user.id }, select: { submittedAt: true, score: true } },
  } satisfies Prisma.QuizSelect;
}

function quizSummary({ id, title, deadline, discipline, attempts }: Prisma.QuizGetPayload<{ select: ReturnType<typeof quizSelect> }>) {
  return { id, title, disciplineId: discipline.id, subject: discipline.name, deadline: deadline.toISOString().slice(0, 10), completed: !!attempts[0]?.submittedAt };
}

function attemptResult(attempt: Pick<QuizAttempt, 'answers' | 'submittedAt' | 'score'> | undefined, total: number) {
  return { answers: attempt?.answers ?? Array<number>(total).fill(-1), submitted: !!attempt?.submittedAt, score: attempt?.score ?? null };
}

function questionsFromJson(questions: Prisma.JsonValue) {
  return questions as unknown as QuizQuestionDto[];
}

@Injectable()
export class LearningService {
  constructor(private readonly prisma: PrismaService) {}

  async listDisciplines(user: SessionUser) {
    const rows = await this.prisma.discipline.findMany({ where: visibleDiscipline(user), select: disciplineSelect, orderBy: [{ name: 'asc' }, { id: 'asc' }] });
    return rows.map((row) => serializeDiscipline(row, user.role === 'TEACHER'));
  }

  async createDiscipline(user: SessionUser, { name, groupIds }: CreateDisciplineDto) {
    if (user.role !== 'TEACHER') throw new ForbiddenException();
    const count = await this.prisma.studyGroup.count({ where: { ...groupsTaughtBy(user.id), id: { in: groupIds } } });
    if (count !== groupIds.length) throw new NotFoundException();
    try {
      const row = await this.prisma.discipline.create({
        data: { name, teacherId: user.id, groups: { createMany: { data: groupIds.map((groupId) => ({ groupId })) } } },
        select: disciplineSelect,
      });
      return serializeDiscipline(row, true);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw new ConflictException();
      throw error;
    }
  }

  async discipline(user: SessionUser, id: string) {
    const isTeacher = user.role === 'TEACHER';
    const row = await this.prisma.discipline.findFirst({
      where: { id, ...visibleDiscipline(user) },
      select: {
        ...disciplineSelect,
        materials: { orderBy: [{ topic: 'asc' }, { title: 'asc' }, { id: 'asc' }], select: { id: true, topic: true, title: true, body: true, url: true } },
        tasks: {
          where: isTeacher ? { teacherId: user.id } : { assignments: { some: { group: { students: { some: { id: user.id } } } } } },
          orderBy: [{ deadline: 'asc' }, { id: 'asc' }],
          select: { id: true, title: true, deadline: true, completions: { where: { studentId: user.id }, select: { taskId: true } } },
        },
        quizzes: { orderBy: [{ deadline: 'asc' }, { id: 'asc' }], select: quizSelect(user) },
      },
    });
    if (!row) throw new NotFoundException();
    return {
      ...serializeDiscipline(row, isTeacher),
      materials: row.materials,
      tasks: row.tasks.map(({ id: taskId, title, deadline, completions }) => ({ id: taskId, title, deadline: deadline.toISOString().slice(0, 10), completed: completions.length > 0 })),
      quizzes: row.quizzes.map(quizSummary),
    };
  }

  private async requireOwnDiscipline(user: SessionUser, id: string) {
    if (user.role !== 'TEACHER') throw new ForbiddenException();
    if (!await this.prisma.discipline.findFirst({ where: { id, teacherId: user.id }, select: { id: true } })) throw new NotFoundException();
  }

  async addMaterial(user: SessionUser, disciplineId: string, input: CreateMaterialDto) {
    await this.requireOwnDiscipline(user, disciplineId);
    if (!input.body && !input.url) throw new BadRequestException();
    return this.prisma.material.create({ data: { ...input, disciplineId }, select: { id: true, topic: true, title: true, body: true, url: true } });
  }

  async publishQuiz(user: SessionUser, disciplineId: string, input: CreateQuizDto) {
    await this.requireOwnDiscipline(user, disciplineId);
    if (input.questions.some(({ correct, options }) => correct >= options.length)) throw new BadRequestException();
    const quiz = await this.prisma.quiz.create({
      data: {
        disciplineId, title: input.title, deadline: new Date(`${input.deadline}T00:00:00.000Z`),
        questions: input.questions.map(({ prompt, options, correct }) => ({ prompt, options, correct })),
      },
      select: quizSelect(user),
    });
    return quizSummary(quiz);
  }

  async listQuizzes(user: SessionUser) {
    const quizzes = await this.prisma.quiz.findMany({ where: { discipline: visibleDiscipline(user) }, select: quizSelect(user), orderBy: [{ deadline: 'asc' }, { id: 'asc' }] });
    return quizzes.map(quizSummary);
  }

  async quiz(user: SessionUser, id: string) {
    const quiz = await this.prisma.quiz.findFirst({
      where: { id, discipline: visibleDiscipline(user) },
      select: { ...quizSelect(user), questions: true, attempts: { where: { studentId: user.id }, select: { answers: true, submittedAt: true, score: true } } },
    });
    if (!quiz) throw new NotFoundException();
    const questions = questionsFromJson(quiz.questions);
    const summary = quizSummary(quiz);
    if (user.role === 'TEACHER') {
      const results = await this.prisma.quizAttempt.findMany({ where: { quizId: id, submittedAt: { not: null } }, select: { student: { select: { login: true } }, score: true }, orderBy: { student: { login: 'asc' } } });
      return { ...summary, role: 'TEACHER' as const, total: questions.length, results: results.map(({ student, score }) => ({ login: student.login, score })) };
    }
    return { ...summary, role: 'STUDENT' as const, questions: questions.map(({ prompt, options }) => ({ prompt, options })), attempt: attemptResult(quiz.attempts[0], questions.length) };
  }

  async saveAnswers(user: SessionUser, quizId: string, answers: number[], submit: boolean) {
    if (user.role !== 'STUDENT') throw new ForbiddenException();
    const quiz = await this.prisma.quiz.findFirst({ where: { id: quizId, discipline: visibleDiscipline(user) }, select: { questions: true } });
    if (!quiz) throw new NotFoundException();
    const questions = questionsFromJson(quiz.questions);
    if (answers.length !== questions.length || answers.some((answer, i) => answer >= questions[i].options.length)) throw new BadRequestException();
    const key = { quizId, studentId: user.id };
    return this.prisma.$transaction(async (tx) => {
      await tx.quizAttempt.createMany({ data: { ...key, answers }, skipDuplicates: true });
      const updated = await tx.quizAttempt.updateMany({
        where: { ...key, submittedAt: null },
        data: { answers, ...(submit ? { submittedAt: new Date(), score: questions.reduce((score, question, i) => score + Number(question.correct === answers[i]), 0) } : {}) },
      });
      if (!submit && !updated.count) throw new ConflictException();
      const attempt = await tx.quizAttempt.findUniqueOrThrow({ where: { quizId_studentId: key } });
      return attemptResult(attempt, questions.length);
    });
  }
}
