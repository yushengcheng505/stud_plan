import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import type { SessionUser } from '../auth/auth.service';
import { Prisma, type StudyGroup } from '../generated/prisma/client';
import { PrismaService } from '../prisma.service';

const summary = { id: true, name: true } as const;

function teacherGroup(group: StudyGroup & { _count?: { students: number } }) {
  return { id: group.id, name: group.name, inviteCode: group.inviteCode, studentCount: group._count?.students ?? 0 };
}

@Injectable()
export class GroupsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(user: SessionUser) {
    if (user.role === 'TEACHER') {
      const groups = await this.prisma.studyGroup.findMany({ where: { teacherId: user.id }, include: { _count: { select: { students: true } } }, orderBy: [{ name: 'asc' }, { id: 'asc' }] });
      return groups.map(teacherGroup);
    }
    const student = await this.prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { group: { select: summary } } });
    return student.group ? [student.group] : [];
  }

  async create(user: SessionUser, name: string) {
    if (user.role !== 'TEACHER') throw new ForbiddenException();
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const group = await this.prisma.studyGroup.create({ data: { name, teacherId: user.id, inviteCode: randomBytes(6).toString('hex').toUpperCase() } });
        return teacherGroup(group);
      } catch (error) {
        if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') || attempt === 2) throw error;
      }
    }
  }

  async join(user: SessionUser, inviteCode: string) {
    if (user.role !== 'STUDENT') throw new ForbiddenException();
    const group = await this.prisma.studyGroup.findUnique({ where: { inviteCode }, select: summary });
    if (!group) throw new NotFoundException('Группа с таким кодом не найдена');
    const result = await this.prisma.user.updateMany({ where: { id: user.id, groupId: null }, data: { groupId: group.id } });
    if (result.count === 0) {
      const student = await this.prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { groupId: true } });
      if (student.groupId !== group.id) throw new ConflictException('Вы уже состоите в другой группе');
    }
    return group;
  }
}
