import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import * as argon2 from 'argon2';
import { randomBytes, createHash } from 'node:crypto';
import { Capability } from '@prisma/client';
import { PrismaService } from './prisma.service';

const sessionDays = 14;
const hashToken = (token: string) =>
  createHash('sha256').update(token).digest('hex');

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService) {}
  async register(
    email: string,
    password: string,
    capability: Capability,
    userAgent?: string,
  ) {
    const account = await this.createAccount(email, password, [capability]);
    return { account, token: await this.createSession(account.id, userAgent) };
  }
  async createAccount(
    email: string,
    password: string,
    capabilities: Capability[],
  ) {
    const normalized = email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(normalized) || password.length < 8)
      throw new UnauthorizedException('Invalid registration data.');
    if (!capabilities.length)
      throw new UnauthorizedException('At least one capability is required.');
    const exists = await this.prisma.account.findUnique({
      where: { email: normalized },
    });
    if (exists) throw new ConflictException('Email already registered.');
    return this.prisma.$transaction(async (tx) => {
      const created = await tx.account.create({
        data: {
          email: normalized,
          passwordHash: await argon2.hash(password, { type: argon2.argon2id }),
          capabilities: {
            create: capabilities.map((capability) => ({ capability })),
          },
        },
        include: { capabilities: true },
      });
      return created;
    });
  }
  async login(email: string, password: string, userAgent?: string) {
    const account = await this.prisma.account.findUnique({
      where: { email: email.trim().toLowerCase() },
    });
    if (
      !account ||
      account.status !== 'ACTIVE' ||
      !(await argon2.verify(account.passwordHash, password))
    )
      throw new UnauthorizedException('Invalid credentials.');
    return { account, token: await this.createSession(account.id, userAgent) };
  }
  async createSession(accountId: string, userAgent?: string) {
    const token = randomBytes(32).toString('base64url');
    await this.prisma.session.create({
      data: {
        accountId,
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + sessionDays * 86400000),
        userAgent,
      },
    });
    return token;
  }
  async accountFromToken(token?: string) {
    if (!token) return null;
    const session = await this.prisma.session.findFirst({
      where: {
        tokenHash: hashToken(token),
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      include: {
        account: {
          include: {
            capabilities: true,
            profile: { include: { region: true } },
            gameProfiles: { include: { game: true } },
            adminRoleAssignments: {
              include: {
                role: {
                  include: { permissions: { include: { permission: true } } },
                },
              },
            },
          },
        },
      },
    });
    if (!session) return null;
    await this.prisma.session.update({
      where: { id: session.id },
      data: { lastUsedAt: new Date() },
    });
    return { session, account: session.account };
  }
  async logout(token?: string) {
    if (token)
      await this.prisma.session.updateMany({
        where: { tokenHash: hashToken(token), revokedAt: null },
        data: { revokedAt: new Date() },
      });
  }
  createCsrfToken() {
    return randomBytes(24).toString('base64url');
  }
}
