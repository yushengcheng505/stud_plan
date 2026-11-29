import { Body, Controller, Get, Header, HttpCode, Post, Req, Res, UseGuards } from '@nestjs/common';
import { CredentialsDto } from './auth.dto';
import { AuthService, SESSION_TTL, type SessionUser } from './auth.service';
import { CurrentUser, SESSION_COOKIE, SessionGuard, sessionToken, type SessionRequest } from './session.guard';

type SessionResponse = { setHeader(name: string, value: string): void };

function setSessionCookie(response: SessionResponse, token: string, maxAge: number) {
  const secure = process.env.SESSION_COOKIE_SECURE === 'true' ? '; Secure' : '';
  response.setHeader('Set-Cookie', `${SESSION_COOKIE}=${token}; Path=/api; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`);
}

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('register')
  @Header('Cache-Control', 'no-store')
  async register(@Body() credentials: CredentialsDto, @Req() request: SessionRequest, @Res({ passthrough: true }) response: SessionResponse) {
    return this.openSession(await this.auth.register(credentials), request, response);
  }

  @Post('login')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async login(@Body() credentials: CredentialsDto, @Req() request: SessionRequest, @Res({ passthrough: true }) response: SessionResponse) {
    return this.openSession(await this.auth.login(credentials), request, response);
  }

  @Get('me')
  @UseGuards(SessionGuard)
  @Header('Cache-Control', 'no-store')
  me(@CurrentUser() user: SessionUser) {
    return user;
  }

  @Post('logout')
  @HttpCode(204)
  logout(@Req() request: SessionRequest, @Res({ passthrough: true }) response: SessionResponse) {
    this.auth.endSession(sessionToken(request));
    setSessionCookie(response, '', 0);
  }

  private openSession(user: SessionUser, request: SessionRequest, response: SessionResponse) {
    this.auth.endSession(sessionToken(request));
    setSessionCookie(response, this.auth.startSession(user), SESSION_TTL);
    return user;
  }
}
