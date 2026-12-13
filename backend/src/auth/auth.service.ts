import { ConflictException, Injectable, OnApplicationBootstrap, UnauthorizedException } from '@nestjs/common';
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { Prisma, type User } from '../generated/prisma/client';
import { PrismaService } from '../prisma.service';
import type { CredentialsDto } from './auth.dto';

const deriveKey = promisify(scrypt);
const teacherLogin = 'teacher';
const secondTeacherLogin = 'teacher2';
export const SESSION_TTL = 8 * 60 * 60;
export type SessionUser = Pick<User, 'id' | 'login' | 'role'>;

type Session = { user: SessionUser; expires: number };

async function hashPassword(password: string, salt = randomBytes(16).toString('hex')) {
  const key = await deriveKey(password, salt, 64) as Buffer;
  return `${salt}:${key.toString('hex')}`;
}

async function matchesPassword(password: string, stored: string) {
  const salt = stored.split(':', 1)[0];
  const computed = await hashPassword(password, salt);
  return stored.length === computed.length && timingSafeEqual(Buffer.from(stored), Buffer.from(computed));
}

function publicUser({ id, login, role }: User): SessionUser {
  return { id, login, role };
}

@Injectable()
export class AuthService implements OnApplicationBootstrap {
  private readonly sessions = new Map<string, Session>();

  constructor(private readonly prisma: PrismaService) {}

  async onApplicationBootstrap() {
    const password = process.env.DEMO_TEACHER_PASSWORD;
    if (!password) return;
    if (password.length < 8 || password.length > 128) throw new Error('DEMO_TEACHER_PASSWORD must be 8–128 characters');
    const teacher = await this.prisma.user.findUniqueOrThrow({ where: { login: teacherLogin } });
    if (!teacher.passwordHash || !(await matchesPassword(password, teacher.passwordHash))) {
      await this.prisma.user.update({ where: { id: teacher.id }, data: { passwordHash: await hashPassword(password) } });
    }
    const secondPassword = process.env.DEMO_SECOND_TEACHER_PASSWORD;
    if (!secondPassword) return;
    if (secondPassword.length < 8 || secondPassword.length > 128) throw new Error('DEMO_SECOND_TEACHER_PASSWORD must be 8–128 characters');
    const second = await this.prisma.user.findUnique({ where: { login: secondTeacherLogin } });
    if (!second) {
      await this.prisma.user.create({ data: { login: secondTeacherLogin, role: 'TEACHER', passwordHash: await hashPassword(secondPassword) } });
    } else if (second.role === 'TEACHER' && (!second.passwordHash || !(await matchesPassword(secondPassword, second.passwordHash)))) {
      await this.prisma.user.update({ where: { id: second.id }, data: { passwordHash: await hashPassword(secondPassword) } });
    }
  }

  async register({ login, password }: CredentialsDto) {
    if (login === teacherLogin || login === secondTeacherLogin) throw new ConflictException('Этот логин уже занят');
    try {
      const user = await this.prisma.user.create({ data: { login, passwordHash: await hashPassword(password) } });
      return publicUser(user);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw new ConflictException('Этот логин уже занят');
      throw error;
    }
  }

  async login({ login, password }: CredentialsDto) {
    const user = await this.prisma.user.findUnique({ where: { login } });
    if (!user?.passwordHash || !(await matchesPassword(password, user.passwordHash))) {
      throw new UnauthorizedException('Неверный логин или пароль');
    }
    return publicUser(user);
  }

  startSession(user: SessionUser) {
    const now = Date.now();
    for (const [token, session] of this.sessions) {
      if (session.expires <= now) this.sessions.delete(token);
    }
    const token = randomBytes(32).toString('hex');
    this.sessions.set(token, { user, expires: now + SESSION_TTL * 1000 });
    return token;
  }

  getUser(token?: string) {
    if (!token) return;
    const session = this.sessions.get(token);
    if (session && session.expires > Date.now()) return session.user;
    this.sessions.delete(token);
  }

  endSession(token?: string) {
    if (token) this.sessions.delete(token);
  }
}
