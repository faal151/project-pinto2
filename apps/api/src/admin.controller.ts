import { Body, Controller, Get, Param, Post, Query, Req } from '@nestjs/common';
import { TournamentStatus } from '@prisma/client';
import type { Request } from 'express';
import { AdminService } from './admin.service';
import { AuthContextService } from './auth-context.service';

@Controller('admin')
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly context: AuthContextService,
  ) {}

  @Get('dashboard')
  async dashboard(@Req() request: Request) {
    await this.context.requireAdmin(request, 'platform.manage');
    return { data: await this.admin.dashboard() };
  }
  @Get('registrations') async registrations(@Req() request: Request) {
    await this.context.requireAdmin(request, 'platform.manage');
    return { data: await this.admin.pendingRegistrations() };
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
}
