import type { Prisma } from '../generated/prisma/client';

export function groupsTaughtBy(teacherId: string): Prisma.StudyGroupWhereInput {
  return { OR: [{ teacherId }, { teachers: { some: { teacherId } } }] };
}
