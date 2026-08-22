import { Body, Controller, Get, Param, Post, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import { ReadModelsService } from './read-models.service';
import { DevelopmentIdentityService } from './development-identity.service';
import { AuthContextService } from './auth-context.service';

@Controller()
export class ReadModelsController {
  constructor(
    private readonly read: ReadModelsService,
    private readonly developmentIdentity: DevelopmentIdentityService,
    private readonly context: AuthContextService,
  ) {}
  @Get('games') async games() {
    return { data: await this.read.games() };
  }
  @Get('games/:gameId/roles') async roles(@Param('gameId') id: string) {
    return { data: await this.read.roles(id) };
  }
  @Get('games/:gameId/tiers') async tiers(@Param('gameId') id: string) {
    return { data: await this.read.tiers(id) };
  }
  @Get('regions') async regions() {
    return { data: await this.read.regions() };
  }
  @Get('public/landing') async landing() {
    return { data: await this.read.landing() };
  }
  @Get('tournaments') async tournaments(
    @Query() query: Record<string, string | undefined>,
  ) {
    return this.read.tournaments(query);
  }
  @Get('tournaments/:slug') async tournamentDetail(
    @Req() request: Request,
    @Param('slug') slug: string,
  ) {
    let accountId: string | null = null;
    try {
      accountId = await this.context.accountId(request);
    } catch {
      // Anonymous viewers still get the public tournament detail.
    }
    return { data: await this.read.tournamentDetail(slug, accountId) };
  }
  @Post('tournaments/:slug/register') async register(
    @Req() request: Request,
    @Param('slug') slug: string,
    @Body()
    body: {
      teamId?: string;
      mainGameProfileIds?: string[];
      substituteGameProfileIds?: string[];
    },
  ) {
    this.context.assertCsrf(request);
    return {
      data: body.teamId
        ? await this.read.registerSquadTournament(
            await this.context.accountId(request),
            slug,
            body,
          )
        : await this.read.registerSoloTournament(
            await this.context.accountId(request),
            slug,
          ),
    };
  }
  @Get('tournaments/:slug/squad-registration') async squadContext(
    @Req() request: Request,
    @Param('slug') slug: string,
  ) {
    return {
      data: await this.read.squadRegistrationContext(
        await this.context.accountId(request),
        slug,
      ),
    };
  }
  @Get('player/home') async home(
    @Req() request: Request,
    @Query('gameId') gameId?: string,
  ) {
    return {
      data: await this.read.playerHome(
        await this.context.accountId(request, true),
        gameId,
      ),
    };
  }
  @Get('player/team') async team(
    @Req() request: Request,
    @Query('gameId') gameId?: string,
  ) {
    return {
      data: await this.read.playerTeam(
        await this.context.accountId(request),
        gameId,
      ),
    };
  }
  @Get('player/registrations') async registrations(@Req() request: Request) {
    return {
      data: await this.read.playerRegistrations(
        await this.context.accountId(request),
      ),
    };
  }
  @Post('player/profile') async onboarding(
    @Req() request: Request,
    @Body()
    body: {
      displayName: string;
      regionId?: string;
      gameId: string;
      ign: string;
      gameUid?: string;
      primaryRoleId?: string;
      secondaryRoleId?: string;
      openToTeam?: boolean;
    },
  ) {
    return {
      data: await this.read.createPlayerProfile(
        (this.context.assertCsrf(request),
        await this.context.accountId(request, true)),
        body,
      ),
    };
  }
}
