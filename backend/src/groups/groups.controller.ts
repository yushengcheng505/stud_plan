import { Body, Controller, Get, Header, HttpCode, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import type { SessionUser } from '../auth/auth.service';
import { CurrentUser, SessionGuard } from '../auth/session.guard';
import { CreateGroupDto, JoinGroupDto, ShareGroupDto } from './groups.dto';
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

  @Post(':id/teachers')
  share(@CurrentUser() user: SessionUser, @Param('id', new ParseUUIDPipe({ version: '4' })) id: string, @Body() input: ShareGroupDto) {
    return this.groups.share(user, id, input.login);
  }

  @Post('join')
  @HttpCode(200)
  join(@CurrentUser() user: SessionUser, @Body() input: JoinGroupDto) {
    return this.groups.join(user, input.code);
  }
}
