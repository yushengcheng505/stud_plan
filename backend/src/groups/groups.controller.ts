import { Body, Controller, Get, Header, HttpCode, Post, UseGuards } from '@nestjs/common';
import type { SessionUser } from '../auth/auth.service';
import { CurrentUser, SessionGuard } from '../auth/session.guard';
import { CreateGroupDto, JoinGroupDto } from './groups.dto';
import { GroupsService } from './groups.service';

@Controller('groups')
@UseGuards(SessionGuard)
export class GroupsController {
  constructor(private readonly groups: GroupsService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  list(@CurrentUser() user: SessionUser) {
    return this.groups.list(user);
  }

  @Post()
  @Header('Cache-Control', 'no-store')
  create(@CurrentUser() user: SessionUser, @Body() input: CreateGroupDto) {
    return this.groups.create(user, input.name);
  }

  @Post('join')
  @HttpCode(200)
  join(@CurrentUser() user: SessionUser, @Body() input: JoinGroupDto) {
    return this.groups.join(user, input.code);
  }
}
