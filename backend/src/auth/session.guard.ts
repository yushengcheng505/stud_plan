import { createParamDecorator, Injectable, UnauthorizedException, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { AuthService, type SessionUser } from './auth.service';

export const SESSION_COOKIE = 'studplan_session';

export type SessionRequest = { headers: { cookie?: string }; user?: SessionUser };

export function sessionToken(request: SessionRequest) {
  return request.headers.cookie?.split(';')
    .map((cookie) => cookie.trim())
    .find((cookie) => cookie.startsWith(`${SESSION_COOKIE}=`))
    ?.slice(SESSION_COOKIE.length + 1);
}

export const CurrentUser = createParamDecorator((_: unknown, context: ExecutionContext) => context.switchToHttp().getRequest<SessionRequest>().user);

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}

  canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<SessionRequest>();
    const user = this.auth.getUser(sessionToken(request));
    if (!user) throw new UnauthorizedException('Войдите в СтудПлан');
    request.user = user;
    return true;
  }
}
