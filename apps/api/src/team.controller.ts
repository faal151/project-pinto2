import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Post,
  Patch,
  Query,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import { AuthContextService } from './auth-context.service';
import { TeamService } from './team.service';
import { TournamentRegistrationService } from './tournament-registration.service';

@Controller()
export class TeamController {
  constructor(
    private readonly teams: TeamService,
    private readonly registration: TournamentRegistrationService,
    private readonly context: AuthContextService,
  ) {}

  @Post('player/teams')
  async create(
    @Req() request: Request,
    @Body() body: { name: string; gameId: string; regionId: string },
  ) {
    this.context.assertCsrf(request);
    const accountId = await this.context.requireCapability(request, 'PLAYER');
    return { data: await this.teams.create(accountId, body) };
  }

  @Get('admin/teams')
  async list(
    @Req() request: Request,
    @Query('status') status?: string,
    @Query('search') search?: string,
  ) {
    await this.context.requireAdmin(request, 'platform.manage');
    return {
      data: await this.teams.adminList(
        status &&
          ['PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED', 'ARCHIVED'].includes(
            status,
          )
          ? (status as never)
          : undefined,
        search,
      ),
    };
  }

  @Get('admin/teams/:id')
  async detail(@Req() request: Request, @Param('id') id: string) {
    await this.context.requireAdmin(request, 'platform.manage');
    return { data: await this.teams.adminDetail(id) };
  }

  @Post('admin/teams')
  async adminCreate(
    @Req() request: Request,
    @Body()
    body: {
      name?: string;
      gameId?: string;
      regionId?: string;
      description?: string;
      leaderAccountId?: string;
      logoMediaId?: string | null;
    },
  ) {
    this.context.assertCsrf(request);
    const actor = await this.context.requireAdmin(request, 'platform.manage');
    return { data: await this.teams.adminCreate(actor, body) };
  }

  @Patch('admin/teams/:id')
  async adminUpdate(
    @Req() request: Request,
    @Param('id') id: string,
    @Body()
    body: {
      name?: string;
      regionId?: string;
      description?: string;
      logoMediaId?: string | null;
      reason?: string;
    },
  ) {
    this.context.assertCsrf(request);
    const actor = await this.context.requireAdmin(request, 'platform.manage');
    return { data: await this.teams.adminUpdate(actor, id, body) };
  }

  @Post('admin/teams/:id/approve')
  async approve(@Req() request: Request, @Param('id') id: string) {
    this.context.assertCsrf(request);
    const actor = await this.context.requireAdmin(request, 'platform.manage');
    return { data: await this.teams.approve(actor, id) };
  }

  @Post('admin/teams/:id/reject')
  async reject(
    @Req() request: Request,
    @Param('id') id: string,
    @Body() body: { reason?: string },
  ) {
    this.context.assertCsrf(request);
    const actor = await this.context.requireAdmin(request, 'platform.manage');
    return { data: await this.teams.reject(actor, id, body.reason) };
  }

  @Get('admin/teams/:id/candidate-members')
  async candidates(
    @Req() request: Request,
    @Param('id') id: string,
    @Query('search') search?: string,
  ) {
    await this.context.requireAdmin(request, 'platform.manage');
    return { data: await this.teams.adminMemberCandidates(id, search) };
  }

  @Post('admin/teams/:id/members')
  async addMember(
    @Req() request: Request,
    @Param('id') id: string,
    @Body() body: { gameProfileId?: string },
  ) {
    this.context.assertCsrf(request);
    const actor = await this.context.requireAdmin(request, 'platform.manage');
    if (!body.gameProfileId)
      throw new BadRequestException('GAME PROFILE IS REQUIRED.');
    return {
      data: await this.teams.adminAddMember(actor, id, body.gameProfileId),
    };
  }

  @Post('admin/teams/:id/members/:accountId/remove')
  async removeMember(
    @Req() request: Request,
    @Param('id') id: string,
    @Param('accountId') accountId: string,
  ) {
    this.context.assertCsrf(request);
    const actor = await this.context.requireAdmin(request, 'platform.manage');
    return { data: await this.teams.adminRemoveMember(actor, id, accountId) };
  }

  @Post('admin/teams/:id/transfer-leadership')
  async transferLeadership(
    @Req() request: Request,
    @Param('id') id: string,
    @Body() body: { newLeaderAccountId?: string; reason?: string },
  ) {
    this.context.assertCsrf(request);
    const actor = await this.context.requireAdmin(request, 'platform.manage');
    return {
      data: await this.teams.adminTransferLeadership(
        actor,
        id,
        body.newLeaderAccountId ?? '',
        body.reason,
      ),
    };
  }

  @Get('admin/teams/:id/eligible-tournaments')
  async eligibleTournaments(@Req() request: Request, @Param('id') id: string) {
    await this.context.requireAdmin(request, 'platform.manage');
    return { data: await this.registration.eligibleTournamentsForTeam(id) };
  }

  @Get('admin/teams/:id/team-eligibility')
  async teamEligibility(
    @Req() request: Request,
    @Param('id') id: string,
    @Query('tournamentId') tournamentId?: string,
  ) {
    await this.context.requireAdmin(request, 'platform.manage');
    return {
      data: await this.registration.teamEligibility(id, tournamentId ?? ''),
    };
  }
}
