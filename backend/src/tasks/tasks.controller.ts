import { Body, Controller, Delete, Get, Header, HttpCode, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import type { SessionUser } from '../auth/auth.service';
import { CurrentUser, SessionGuard } from '../auth/session.guard';
import { CreateTaskDto, TaskCompletionDto, UpdateTaskDto } from './tasks.dto';
import { TasksService } from './tasks.service';

@Controller('tasks')
@UseGuards(SessionGuard)
export class TasksController {
  constructor(private readonly tasks: TasksService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  list(@CurrentUser() user: SessionUser) {
    return this.tasks.list(user);
  }

  @Post()
  create(@CurrentUser() user: SessionUser, @Body() task: CreateTaskDto) {
    return this.tasks.create(user, task);
  }

  @Patch(':id')
  update(@CurrentUser() user: SessionUser, @Param('id', new ParseUUIDPipe({ version: '4' })) id: string, @Body() task: UpdateTaskDto) {
    return this.tasks.update(user, id, task);
  }

  @Patch(':id/completion')
  setCompletion(@CurrentUser() user: SessionUser, @Param('id', new ParseUUIDPipe({ version: '4' })) id: string, @Body() input: TaskCompletionDto) {
    return this.tasks.setCompletion(user, id, input.completed);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@CurrentUser() user: SessionUser, @Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    return this.tasks.remove(user, id);
  }
}
