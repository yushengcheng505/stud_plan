import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, type Task } from '../generated/prisma/client';
import { PrismaService } from '../prisma.service';
import { CreateTaskDto, UpdateTaskDto } from './tasks.dto';

function serializeTask(task: Task) {
  return { ...task, deadline: task.deadline.toISOString().slice(0, 10) };
}

function toDatabaseDate(date: string) {
  return new Date(`${date}T00:00:00.000Z`);
}

@Injectable()
export class TasksService {
  constructor(private readonly prisma: PrismaService) {}

  async list() {
    const tasks = await this.prisma.task.findMany({ orderBy: [{ deadline: 'asc' }, { id: 'asc' }] });
    return tasks.map(serializeTask);
  }

  async create({ deadline, ...fields }: CreateTaskDto) {
    return serializeTask(await this.prisma.task.create({ data: { ...fields, deadline: toDatabaseDate(deadline) } }));
  }

  async update(id: string, { deadline, ...fields }: UpdateTaskDto) {
    try {
      const data = deadline === undefined ? fields : { ...fields, deadline: toDatabaseDate(deadline) };
      return serializeTask(await this.prisma.task.update({ where: { id }, data }));
    } catch (error) {
      this.rethrowTaskError(error);
    }
  }

  async remove(id: string) {
    try {
      await this.prisma.task.delete({ where: { id } });
    } catch (error) {
      this.rethrowTaskError(error);
    }
  }

  private rethrowTaskError(error: unknown): never {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      throw new NotFoundException('Задание не найдено');
    }
    throw error;
  }
}
