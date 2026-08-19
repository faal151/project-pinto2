import { Controller, Get, Req } from '@nestjs/common';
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
}
