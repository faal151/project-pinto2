import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from './auth.service';
import { DevelopmentIdentityService } from './development-identity.service';

@Injectable()
export class AuthContextService {
  constructor(
    private readonly auth: AuthService,
    private readonly development: DevelopmentIdentityService,
  ) {}
  async accountId(request: Request, allowDevelopmentFallback = false) {
    const token =
      typeof request.cookies?.pintoo_session === 'string'
        ? request.cookies.pintoo_session
        : undefined;
    const viewer = await this.auth.accountFromToken(token);
    if (viewer) return viewer.account.id;
    if (allowDevelopmentFallback && process.env.NODE_ENV !== 'production')
      return this.development.requirePlayerAccountId();
    throw new UnauthorizedException();
  }
  async requireAdmin(request: Request, permission: string) {
    const token =
      typeof request.cookies?.pintoo_session === 'string'
        ? request.cookies.pintoo_session
        : undefined;
    const viewer = await this.auth.accountFromToken(token);
    if (!viewer) throw new UnauthorizedException();
    const allowed = viewer.account.adminRoleAssignments.some(
      (assignment) =>
        assignment.scopeType === 'GLOBAL' &&
        assignment.role.permissions.some(
          (rolePermission) => rolePermission.permission.code === permission,
        ),
    );
    if (!allowed) throw new ForbiddenException();
    return viewer.account.id;
  }
  async requireCapability(
    request: Request,
    capability: 'PLAYER' | 'ORGANIZER',
  ) {
    const accountId = await this.accountId(request);
    const allowed = await this.auth.accountFromToken(
      typeof request.cookies?.pintoo_session === 'string'
        ? request.cookies.pintoo_session
        : undefined,
    );
    if (
      !allowed?.account.capabilities.some(
        (item) => item.capability === capability,
      )
    )
      throw new ForbiddenException(`${capability} capability required.`);
    return accountId;
  }
  async requireAnyCapability(
    request: Request,
    ...capabilities: Array<'PLAYER' | 'ORGANIZER'>
  ) {
    const accountId = await this.accountId(request);
    const viewer = await this.auth.accountFromToken(
      typeof request.cookies?.pintoo_session === 'string'
        ? request.cookies.pintoo_session
        : undefined,
    );
    const owned = viewer?.account.capabilities.map((item) => item.capability);
    if (!owned?.some((capability) => capabilities.includes(capability)))
      throw new ForbiddenException(
        `${capabilities.join(' or ')} capability required.`,
      );
    return accountId;
  }
  assertCsrf(request: Request) {
    const cookie =
      typeof request.cookies?.pintoo_csrf === 'string'
        ? request.cookies.pintoo_csrf
        : undefined;
    const header = request.headers['x-csrf-token'];
    if (!cookie || typeof header !== 'string' || cookie !== header)
      throw new ForbiddenException('Invalid CSRF token.');
  }
}
