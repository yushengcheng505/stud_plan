import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { SessionUser } from '../auth/auth.service';
import { Prisma, type Task } from '../generated/prisma/client';
import { PrismaService } from '../prisma.service';
import { groupsTaughtBy } from '../groups/group-access';
import { CreateTaskDto, UpdateTaskDto } from './tasks.dto';

const teacherInclude = {
  assignments: {
    orderBy: [{ group: { name: 'asc' } }, { groupId: 'asc' }],
    select: { groupId: true, group: { select: { name: true, _count: { select: { students: true } } } } },
  },
  completions: { select: { student: { select: { groupId: true } } } },
} satisfies Prisma.TaskInclude;

type TeacherTask = Prisma.TaskGetPayload<{ include: typeof teacherInclude }>;

function serializeTask({ id, title, subject, description, deadline, priority, disciplineId }: Task, completed = false) {
  return { id, title, subject, description, deadline: deadline.toISOString().slice(0, 10), priority, completed, disciplineId };
}

function serializeTeacherTask(task: TeacherTask) {
  const completedByGroup = new Map<string, number>();
  for (const { student: { groupId } } of task.completions) {
    if (groupId) completedByGroup.set(groupId, (completedByGroup.get(groupId) ?? 0) + 1);
  }
  return {
    ...serializeTask(task),
    groups: task.assignments.map(({ groupId, group }) => ({
      id: groupId,
      name: group.name,
      completed: completedByGroup.get(groupId) ?? 0,
      total: group._count.students,
    })),
  };
}

function visibleToStudent(studentId: string): Prisma.TaskWhereInput {
  return { assignments: { some: { group: { students: { some: { id: studentId } } } } } };
}

function toDatabaseDate(date: string) {
  return new Date(`${date}T00:00:00.000Z`);
}

function requireRole(user: SessionUser, role: SessionUser['role']) {
  if (user.role !== role) throw new ForbiddenException();
}

@Injectable()
export class TasksService {
  constructor(private readonly prisma: PrismaService) {}

  async list(user: SessionUser) {
    const orderBy = [{ deadline: 'asc' }, { id: 'asc' }] satisfies Prisma.TaskOrderByWithRelationInput[];
    if (user.role === 'TEACHER') {
      const tasks = await this.prisma.task.findMany({ where: { teacherId: user.id }, include: teacherInclude, orderBy });
      return tasks.map(serializeTeacherTask);
    }
    const tasks = await this.prisma.task.findMany({
      where: visibleToStudent(user.id),
      orderBy,
      include: { completions: { where: { studentId: user.id }, select: { taskId: true } } },
    });
    return tasks.map((task) => serializeTask(task, task.completions.length > 0));
  }

  async create(user: SessionUser, { deadline, groupIds, disciplineId, subject, ...fields }: CreateTaskDto) {
    requireRole(user, 'TEACHER');
    await this.requireOwnGroups(user.id, groupIds);
    const subjectFields = await this.taskSubject(user.id, disciplineId, subject, groupIds);
    return serializeTeacherTask(await this.prisma.task.create({
      data: { ...fields, ...subjectFields, teacherId: user.id, deadline: toDatabaseDate(deadline), assignments: { createMany: { data: groupIds.map((groupId) => ({ groupId })) } } },
      include: teacherInclude,
    }));
  }

  async update(user: SessionUser, id: string, { deadline, groupIds, disciplineId, subject, ...fields }: UpdateTaskDto) {
    requireRole(user, 'TEACHER');
    try {
      if (groupIds) await this.requireOwnGroups(user.id, groupIds);
      const current = await this.prisma.task.findUniqueOrThrow({ where: { id, teacherId: user.id }, select: { subject: true, disciplineId: true, assignments: { select: { groupId: true } } } });
      const allGroups = [...new Set([...current.assignments.map(({ groupId }) => groupId), ...(groupIds ?? [])])];
      const subjectFields = await this.taskSubject(user.id, disciplineId, subject ?? current.subject, allGroups);
      return serializeTeacherTask(await this.prisma.task.update({
        where: { id, teacherId: user.id },
        data: {
          ...fields,
          ...subjectFields,
          ...(deadline === undefined ? {} : { deadline: toDatabaseDate(deadline) }),
          ...(groupIds ? { assignments: { createMany: { data: groupIds.map((groupId) => ({ groupId })), skipDuplicates: true } } } : {}),
        },
        include: teacherInclude,
      }));
    } catch (error) {
      this.rethrowTaskError(error);
    }
  }

  private async taskSubject(teacherId: string, disciplineId: string | undefined, subject: string | undefined, groupIds: string[]) {
    if (!disciplineId && !subject) throw new BadRequestException();
    const discipline = await this.prisma.discipline.findFirst({
      where: { teacherId, ...(disciplineId ? { id: disciplineId } : { name: subject }) },
      select: { id: true, name: true, groups: { select: { groupId: true } } },
    });
    if (discipline && groupIds.every((id) => discipline.groups.some(({ groupId }) => groupId === id))) {
      return { subject: discipline.name, disciplineId: discipline.id };
    }
    if (disciplineId) throw new BadRequestException();
    return { subject: subject!, disciplineId: null };
  }

  async remove(user: SessionUser, id: string) {
    requireRole(user, 'TEACHER');
    try {
      await this.prisma.task.delete({ where: { id, teacherId: user.id } });
    } catch (error) {
      this.rethrowTaskError(error);
    }
  }

  async setCompletion(user: SessionUser, taskId: string, completed: boolean) {
    requireRole(user, 'STUDENT');
    try {
      return await this.prisma.$transaction(async (tx) => {
        const task = await tx.task.findFirstOrThrow({ where: { id: taskId, ...visibleToStudent(user.id) } });
        const key = { taskId, studentId: user.id };
        if (completed) await tx.taskCompletion.createMany({ data: key, skipDuplicates: true });
        else await tx.taskCompletion.deleteMany({ where: key });
        return serializeTask(task, completed);
      });
    } catch (error) {
      this.rethrowTaskError(error);
    }
  }

  private async requireOwnGroups(teacherId: string, ids: string[]) {
    const count = await this.prisma.studyGroup.count({ where: { id: { in: ids }, ...groupsTaughtBy(teacherId) } });
    if (count !== ids.length) throw new NotFoundException('Одна из групп не найдена');
  }

  private rethrowTaskError(error: unknown): never {
    if (error instanceof Prisma.PrismaClientKnownRequestError && ['P2025', 'P2003'].includes(error.code)) {
      throw new NotFoundException('Задание не найдено');
    }
    throw error;
  }
}
