import { Body, Controller, Get, Header, HttpCode, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import type { SessionUser } from '../auth/auth.service';
import { CurrentUser, SessionGuard } from '../auth/session.guard';
import { CreateDisciplineDto, CreateMaterialDto, CreateQuizDto, QuizAnswersDto } from './learning.dto';
import { LearningService } from './learning.service';

const uuid = new ParseUUIDPipe({ version: '4' });

@Controller()
@UseGuards(SessionGuard)
export class LearningController {
  constructor(private readonly learning: LearningService) {}

  @Get('disciplines')
  @Header('Cache-Control', 'no-store')
  list(@CurrentUser() user: SessionUser) {
    return this.learning.listDisciplines(user);
  }

  @Post('disciplines')
  create(@CurrentUser() user: SessionUser, @Body() input: CreateDisciplineDto) {
    return this.learning.createDiscipline(user, input);
  }

  @Get('disciplines/:id')
  @Header('Cache-Control', 'no-store')
  detail(@CurrentUser() user: SessionUser, @Param('id', uuid) id: string) {
    return this.learning.discipline(user, id);
  }

  @Post('disciplines/:id/materials')
  material(@CurrentUser() user: SessionUser, @Param('id', uuid) id: string, @Body() input: CreateMaterialDto) {
    return this.learning.addMaterial(user, id, input);
  }

  @Post('disciplines/:id/quizzes')
  publish(@CurrentUser() user: SessionUser, @Param('id', uuid) id: string, @Body() input: CreateQuizDto) {
    return this.learning.publishQuiz(user, id, input);
  }

  @Get('quizzes')
  @Header('Cache-Control', 'no-store')
  feed(@CurrentUser() user: SessionUser) {
    return this.learning.listQuizzes(user);
  }

  @Get('quizzes/:id')
  @Header('Cache-Control', 'no-store')
  quiz(@CurrentUser() user: SessionUser, @Param('id', uuid) id: string) {
    return this.learning.quiz(user, id);
  }

  @Patch('quizzes/:id/answers')
  answers(@CurrentUser() user: SessionUser, @Param('id', uuid) id: string, @Body() input: QuizAnswersDto) {
    return this.learning.saveAnswers(user, id, input.answers, false);
  }

  @Post('quizzes/:id/submit')
  @HttpCode(200)
  submit(@CurrentUser() user: SessionUser, @Param('id', uuid) id: string, @Body() input: QuizAnswersDto) {
    return this.learning.saveAnswers(user, id, input.answers, true);
  }
}
