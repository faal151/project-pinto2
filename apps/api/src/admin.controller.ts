import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { TournamentStatus } from '@prisma/client';
import type { Request } from 'express';
import { AdminService } from './admin.service';
import { AuthContextService } from './auth-context.service';
import { TournamentRegistrationService } from './tournament-registration.service';

@Controller('admin')
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly context: AuthContextService,
    private readonly registration: TournamentRegistrationService,
  ) {}

  @Get('dashboard')
  async dashboard(@Req() request: Request) {
    await this.context.requireAdmin(request, 'platform.manage');
    return { data: await this.admin.dashboard() };
  }
  @Get('registrations') async registrations(
    @Req() request: Request,
    @Query('filter') filter?: string,
    @Query('search') search?: string,
  ) {
    await this.context.requireAdmin(request, 'platform.manage');
    return { data: await this.admin.registrations(filter, search) };
  }
  @Post('registrations/:id/payment') async payment(
    @Req() request: Request,
    @Param('id') id: string,
    @Body() body: { status: 'CONFIRMED' | 'REJECTED' },
  ) {
    this.context.assertCsrf(request);
    const accountId = await this.context.requireAdmin(
      request,
      'platform.manage',
    );
    return { data: await this.admin.updatePayment(id, body.status, accountId) };
  }
  @Get('tournaments') async tournaments(
    @Req() request: Request,
    @Query('status') status?: TournamentStatus,
  ) {
    await this.context.requireAdmin(request, 'platform.manage');
    return { data: await this.admin.pendingTournaments(status) };
  }
  @Get('tournaments/:id') async tournament(
    @Req() request: Request,
    @Param('id') id: string,
  ) {
    await this.context.requireAdmin(request, 'platform.manage');
    return { data: await this.admin.tournament(id) };
  }
  @Post('tournaments') async createTournament(
    @Req() request: Request,
    @Body() body: never,
  ) {
    this.context.assertCsrf(request);
    const actor = await this.context.requireAdmin(request, 'platform.manage');
    return { data: await this.admin.createTournament(actor, body) };
  }
  @Patch('tournaments/:id') async updateTournament(
    @Req() request: Request,
    @Param('id') id: string,
    @Body()
    body: {
      reason?: string;
      bannerMediaId?: string | null;
      posterMediaId?: string | null;
    },
  ) {
    this.context.assertCsrf(request);
    const actor = await this.context.requireAdmin(request, 'platform.manage');
    return {
      data: await this.admin.updateTournament(
        actor,
        id,
        body as never,
        body.reason,
      ),
    };
  }
  @Post('tournaments/:id/review') async review(
    @Req() request: Request,
    @Param('id') id: string,
    @Body()
    body: {
      action: 'REVISION' | 'REJECT' | 'VERIFY_PRIZE' | 'APPROVE' | 'PUBLISH';
      reason?: string;
      internalAdminNote?: string;
    },
  ) {
    this.context.assertCsrf(request);
    const actor = await this.context.requireAdmin(request, 'platform.manage');
    return {
      data: await this.admin.reviewTournament(
        id,
        body.action,
        actor,
        body.reason,
        body.internalAdminNote,
      ),
    };
  }
  @Get('users') async users(
    @Req() request: Request,
    @Query('filter') filter?: string,
    @Query('search') search?: string,
    @Query('gameId') gameId?: string,
  ) {
    await this.context.requireAdmin(request, 'platform.manage');
    return { data: await this.admin.users(filter, search, gameId) };
  }
  @Get('users/:id') async user(
    @Req() request: Request,
    @Param('id') id: string,
  ) {
    await this.context.requireAdmin(request, 'platform.manage');
    return { data: await this.admin.user(id) };
  }
  @Post('users') async createUser(
    @Req() request: Request,
    @Body()
    body: {
      email?: string;
      password?: string;
      capabilities?: string[];
      displayName?: string;
    },
  ) {
    this.context.assertCsrf(request);
    const actor = await this.context.requireAdmin(request, 'platform.manage');
    return { data: await this.admin.createUser(actor, body) };
  }
  @Patch('users/:id') async updateUser(
    @Req() request: Request,
    @Param('id') id: string,
    @Body()
    body: {
      displayName?: string;
      capabilities?: string[];
      status?: string;
      reason?: string;
    },
  ) {
    this.context.assertCsrf(request);
    const actor = await this.context.requireAdmin(request, 'platform.manage');
    return { data: await this.admin.updateUser(actor, id, body) };
  }
  @Post('users/:id/game-profiles') async addUserGameProfile(
    @Req() request: Request,
    @Param('id') id: string,
    @Body()
    body: {
      gameId?: string;
      ign?: string;
      primaryRoleId?: string | null;
      secondaryRoleId?: string | null;
    },
  ) {
    this.context.assertCsrf(request);
    const actor = await this.context.requireAdmin(request, 'platform.manage');
    return { data: await this.admin.addUserGameProfile(actor, id, body) };
  }
  @Post('tournaments/:id/register-team') async registerTeam(
    @Req() request: Request,
    @Param('id') id: string,
    @Body()
    body: {
      teamId?: string;
      mainGameProfileIds?: string[];
      substituteGameProfileIds?: string[];
    },
  ) {
    this.context.assertCsrf(request);
    const actor = await this.context.requireAdmin(request, 'platform.manage');
    return {
      data: await this.registration.adminRegisterTeam(actor, id, body),
    };
  }
  private async action(
    request: Request,
    id: string,
    action: 'REVISION' | 'REJECT' | 'VERIFY_PRIZE' | 'APPROVE' | 'PUBLISH',
    body: { reason?: string; internalAdminNote?: string },
  ) {
    this.context.assertCsrf(request);
    const actor = await this.context.requireAdmin(request, 'platform.manage');
    return {
      data: await this.admin.reviewTournament(
        id,
        action,
        actor,
        body.reason,
        body.internalAdminNote,
      ),
    };
  }
  @Post('tournaments/:id/request-revision') async revision(
    @Req() request: Request,
    @Param('id') id: string,
    @Body() body: { reason?: string; internalAdminNote?: string },
  ) {
    return this.action(request, id, 'REVISION', body);
  }
  @Post('tournaments/:id/reject') async reject(
    @Req() request: Request,
    @Param('id') id: string,
    @Body() body: { reason?: string; internalAdminNote?: string },
  ) {
    return this.action(request, id, 'REJECT', body);
  }
  @Post('tournaments/:id/verify-prize') async verifyPrize(
    @Req() request: Request,
    @Param('id') id: string,
    @Body() body: { internalAdminNote?: string },
  ) {
    return this.action(request, id, 'VERIFY_PRIZE', body);
  }
  @Post('tournaments/:id/approve') async approve(
    @Req() request: Request,
    @Param('id') id: string,
    @Body() body: { internalAdminNote?: string },
  ) {
    return this.action(request, id, 'APPROVE', body);
  }
  @Post('tournaments/:id/publish') async publish(
    @Req() request: Request,
    @Param('id') id: string,
    @Body() body: { internalAdminNote?: string },
  ) {
    return this.action(request, id, 'PUBLISH', body);
  }

  @Post('tournaments/:id/return-to-draft') async returnToDraft(
    @Req() request: Request,
    @Param('id') id: string,
  ) {
    this.context.assertCsrf(request);
    const actor = await this.context.requireAdmin(request, 'platform.manage');
    return {
      data: await this.admin.returnTournamentToDraft(id, actor),
    };
  }
}
