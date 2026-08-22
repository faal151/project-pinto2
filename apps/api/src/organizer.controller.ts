import { Body, Controller, Get, Param, Patch, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { AuthContextService } from './auth-context.service';
import { OrganizerService } from './organizer.service';

@Controller('organizer')
export class OrganizerController {
  constructor(
    private readonly organizer: OrganizerService,
    private readonly context: AuthContextService,
  ) {}
  @Get('profile') async profile(@Req() request: Request) {
    return {
      data: await this.organizer.profile(
        await this.context.requireCapability(request, 'ORGANIZER'),
      ),
    };
  }
  @Patch('profile') async updateProfile(
    @Req() request: Request,
    @Body() body: { displayName?: string; logoMediaId?: string | null },
  ) {
    this.context.assertCsrf(request);
    return {
      data: await this.organizer.updateProfile(
        await this.context.requireCapability(request, 'ORGANIZER'),
        body,
      ),
    };
  }
  @Get('tournaments') async list(@Req() request: Request) {
    return {
      data: await this.organizer.list(
        await this.context.requireCapability(request, 'ORGANIZER'),
      ),
    };
  }
  @Get('tournaments/:id') async detail(
    @Req() request: Request,
    @Param('id') id: string,
  ) {
    return {
      data: await this.organizer.detail(
        await this.context.requireCapability(request, 'ORGANIZER'),
        id,
      ),
    };
  }
  @Post() async create(@Req() request: Request, @Body() body: never) {
    this.context.assertCsrf(request);
    return {
      data: await this.organizer.create(
        await this.context.requireCapability(request, 'ORGANIZER'),
        body,
      ),
    };
  }
  @Patch('tournaments/:id') async update(
    @Req() request: Request,
    @Param('id') id: string,
    @Body() body: never,
  ) {
    this.context.assertCsrf(request);
    return {
      data: await this.organizer.update(
        await this.context.requireCapability(request, 'ORGANIZER'),
        id,
        body,
      ),
    };
  }
  @Post('tournaments/:id/submit') async submit(
    @Req() request: Request,
    @Param('id') id: string,
  ) {
    this.context.assertCsrf(request);
    return {
      data: await this.organizer.submit(
        await this.context.requireCapability(request, 'ORGANIZER'),
        id,
      ),
    };
  }
}
