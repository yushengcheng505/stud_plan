import { Module } from '@nestjs/common';
import { AuthController } from './auth/auth.controller';
import { AuthService } from './auth/auth.service';
import { SessionGuard } from './auth/session.guard';
import { GroupsController } from './groups/groups.controller';
import { GroupsService } from './groups/groups.service';
import { LearningController } from './learning/learning.controller';
import { LearningService } from './learning/learning.service';
import { PrismaService } from './prisma.service';
import { TasksController } from './tasks/tasks.controller';
import { TasksService } from './tasks/tasks.service';

@Module({
  controllers: [AuthController, GroupsController, TasksController, LearningController],
  providers: [PrismaService, AuthService, SessionGuard, GroupsService, TasksService, LearningService],
})
export class AppModule {}
