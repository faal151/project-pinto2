import {
  Body,
  Controller,
  Get,
  Post,
  Req,
  Res,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { Capability } from '@prisma/client';
import type { Request, Response } from 'express';
import { AuthService } from './auth.service';

const cookie = 'pintoo_session';
const csrfCookie = 'pintoo_csrf';
const sessionToken = (request: Request) =>
  typeof request.cookies?.[cookie] === 'string'
    ? request.cookies[cookie]
    : undefined;
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}
  private setCookie(response: Response, token: string) {
    response.cookie(cookie, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 14 * 86400000,
    });
  }
  @Get('csrf') csrf(@Res({ passthrough: true }) response: Response) {
    const token = this.auth.createCsrfToken();
    response.cookie(csrfCookie, token, {
      httpOnly: false,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
    });
    return { data: { csrfToken: token } };
  }
  @Post('register') async register(
    @Body() body: { email: string; password: string; capability: Capability },
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    if (![Capability.PLAYER, Capability.ORGANIZER].includes(body.capability))
      throw new UnauthorizedException('Invalid capability.');
    const result = await this.auth.register(
      body.email,
      body.password,
      body.capability,
      request.headers['user-agent'],
    );
    this.setCookie(response, result.token);
    return {
      data: {
        account: {
          id: result.account.id,
          email: result.account.email,
          capabilities: [body.capability],
        },
      },
    };
  }
  @Post('login') async login(
    @Body() body: { email: string; password: string },
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.auth.login(
      body.email,
      body.password,
      request.headers['user-agent'],
    );
    this.setCookie(response, result.token);
    return {
      data: { account: { id: result.account.id, email: result.account.email } },
    };
  }
  @Get('me') async me(@Req() request: Request) {
    const viewer = await this.auth.accountFromToken(sessionToken(request));
    if (!viewer) throw new UnauthorizedException();
    return {
      data: {
        account: {
          id: viewer.account.id,
          email: viewer.account.email,
          capabilities: viewer.account.capabilities.map(
            (item) => item.capability,
          ),
          adminRoles: viewer.account.adminRoleAssignments.map((assignment) => ({
            role: assignment.role.name,
            scopeType: assignment.scopeType,
            scopeId: assignment.scopeId,
          })),
        },
        profile: viewer.account.profile
          ? {
              id: viewer.account.profile.id,
              displayName: viewer.account.profile.displayName,
              region: viewer.account.profile.region
                ? {
                    id: viewer.account.profile.region.id,
                    name: viewer.account.profile.region.name,
                  }
                : null,
            }
          : null,
        gameProfiles: viewer.account.gameProfiles.map((profile) => ({
          id: profile.id,
          game: { id: profile.game.id, name: profile.game.name },
          ign: profile.ign,
        })),
      },
    };
  }
  @Post('logout') async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const csrf = request.headers['x-csrf-token'];
    if (typeof csrf !== 'string' || csrf !== request.cookies?.[csrfCookie])
      throw new ForbiddenException('Invalid CSRF token.');
    await this.auth.logout(sessionToken(request));
    response.clearCookie(cookie, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
    });
    return { data: { loggedOut: true } };
  }
}
