import {
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  CompetitionType,
  Prisma,
  PrizeStatus,
  TournamentStatus,
} from '@prisma/client';
import { PrismaService } from './prisma.service';
import { DomainInvariantsService } from './domain-invariants.service';

const publicStatuses: TournamentStatus[] = [
  TournamentStatus.PUBLISHED,
  TournamentStatus.REGISTRATION_CLOSED,
  TournamentStatus.IN_PROGRESS,
  TournamentStatus.COMPLETED,
];

@Injectable()
export class ReadModelsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly invariants: DomainInvariantsService,
  ) {}
  async games() {
    const games = await this.prisma.game.findMany({
      where: { status: 'ACTIVE' },
      orderBy: { sortOrder: 'asc' },
    });
    return games.map((g) => ({
      id: g.id,
      name: g.name,
      slug: g.slug,
      supportsRoles: g.supportsRoles,
      logo: null,
      sortOrder: g.sortOrder,
    }));
  }
  async roles(gameId: string) {
    return this.prisma.gameRole.findMany({
      where: { gameId, isActive: true },
      select: { id: true, name: true, slug: true, sortOrder: true },
      orderBy: { sortOrder: 'asc' },
    });
  }
  async regions() {
    return this.prisma.region.findMany({
      where: { isActive: true },
      select: { id: true, parentId: true, type: true, name: true, slug: true },
      orderBy: { name: 'asc' },
    });
  }
  async tiers(gameId: string) {
    return this.prisma.tier.findMany({
      where: { gameId, isActive: true },
      select: {
        id: true,
        name: true,
        code: true,
        rankOrder: true,
        minimumCp: true,
        maximumCp: true,
        visualToken: true,
      },
      orderBy: { rankOrder: 'asc' },
    });
  }
  private card(t: {
    id: string;
    slug: string;
    name: string;
    competitionType: CompetitionType;
    tierMode: string;
    prizePool: Prisma.Decimal;
    entryFee: Prisma.Decimal;
    registrationOpenAt: Date;
    registrationCloseAt: Date;
    startAt: Date;
    maxParticipants: number;
    status: TournamentStatus;
    prizeVerificationStatus: PrizeStatus;
    game: { id: string; name: string; slug: string };
    region: { id: string; name: string; slug: string };
    minTier: { id: string; name: string; code: string } | null;
    maxTier: { id: string; name: string; code: string } | null;
    _count?: { registrations: number };
  }) {
    return {
      id: t.id,
      slug: t.slug,
      name: t.name,
      game: t.game,
      region: t.region,
      artwork: null,
      competitionType: t.competitionType,
      tierMode: t.tierMode,
      tierRequirement: t.minTier ? { min: t.minTier, max: t.maxTier } : null,
      prizePool: t.prizePool.toString(),
      entryFee: t.entryFee.toString(),
      registrationOpenAt: t.registrationOpenAt,
      registrationCloseAt: t.registrationCloseAt,
      startAt: t.startAt,
      maxParticipants: t.maxParticipants,
      registeredCount: t._count?.registrations ?? 0,
      status: t.status,
      prizeVerificationStatus: t.prizeVerificationStatus,
    };
  }
  private async publicTournaments(
    where: Prisma.TournamentWhereInput = {},
    take = 20,
  ) {
    return this.prisma.tournament.findMany({
      where: {
        ...where,
        status: { in: publicStatuses },
        OR: [
          { prizeVerificationStatus: PrizeStatus.VERIFIED },
          { prizeVerificationStatus: PrizeStatus.NOT_REQUIRED },
        ],
      },
      include: {
        game: { select: { id: true, name: true, slug: true } },
        region: { select: { id: true, name: true, slug: true } },
        minTier: { select: { id: true, name: true, code: true } },
        maxTier: { select: { id: true, name: true, code: true } },
        _count: { select: { registrations: true } },
      },
      orderBy: { startAt: 'asc' },
      take,
    });
  }
  async landing() {
    const tournaments = await this.publicTournaments({}, 8);
    const featured =
      tournaments.find((t) => t.isFeatured) ?? tournaments[0] ?? null;
    return {
      featuredTournament: featured ? this.card(featured) : null,
      upcomingTournaments: tournaments
        .filter((t) => t.id !== featured?.id)
        .slice(0, 3)
        .map((t) => this.card(t)),
      playerLeaderboardPreview: [],
      teamLeaderboardPreview: [],
      sponsors: await this.prisma.sponsorPlacement.findMany({
        where: {
          placementType: 'LANDING',
          isActive: true,
          startAt: { lte: new Date() },
          endAt: { gt: new Date() },
          sponsor: { status: 'ACTIVE' },
        },
        select: {
          placementType: true,
          sponsor: { select: { id: true, name: true } },
        },
        take: 8,
      }),
    };
  }
  async tournaments(query: Record<string, string | undefined>) {
    const where: Prisma.TournamentWhereInput = {};
    if (query.gameId) where.gameId = query.gameId;
    if (query.regionId) where.regionId = query.regionId;
    if (
      query.status &&
      publicStatuses.includes(query.status as TournamentStatus)
    )
      where.status = query.status as TournamentStatus;
    if (query.tierMode) where.tierMode = query.tierMode as never;
    if (query.tierId)
      where.OR = [{ minTierId: query.tierId }, { maxTierId: query.tierId }];
    if (query.search)
      where.name = { contains: query.search, mode: 'insensitive' };
    const list = await this.publicTournaments(
      where,
      Math.min(Number(query.limit) || 20, 50),
    );
    const sorted =
      query.sort === 'prize_highest'
        ? [...list].sort((a, b) => b.prizePool.comparedTo(a.prizePool))
        : query.sort === 'registration_closing'
          ? [...list].sort(
              (a, b) =>
                a.registrationCloseAt.getTime() -
                b.registrationCloseAt.getTime(),
            )
          : list;
    return {
      data: sorted.map((t) => this.card(t)),
      meta: { nextCursor: null },
    };
  }
  async tournamentDetail(slug: string) {
    const tournament = await this.prisma.tournament.findFirst({
      where: {
        slug,
        status: { in: publicStatuses },
        OR: [
          { prizeVerificationStatus: PrizeStatus.VERIFIED },
          { prizeVerificationStatus: PrizeStatus.NOT_REQUIRED },
        ],
      },
      include: {
        game: { select: { id: true, name: true, slug: true } },
        region: { select: { id: true, name: true } },
        season: { select: { id: true, name: true } },
        minTier: { select: { id: true, name: true, code: true } },
        maxTier: { select: { id: true, name: true, code: true } },
        organizer: { select: { profile: { select: { displayName: true } } } },
        _count: { select: { registrations: true } },
      },
    });
    if (!tournament) throw new NotFoundException('Tournament not found.');
    const sponsors = await this.prisma.sponsorPlacement.findMany({
      where: {
        tournamentId: tournament.id,
        isActive: true,
        startAt: { lte: new Date() },
        endAt: { gt: new Date() },
        sponsor: { status: 'ACTIVE' },
      },
      select: { sponsor: { select: { id: true, name: true } } },
    });
    return {
      id: tournament.id,
      slug: tournament.slug,
      name: tournament.name,
      game: tournament.game,
      region: tournament.region,
      organizer: {
        displayName:
          tournament.organizer.profile?.displayName ?? 'PINTOO Organizer',
      },
      season: tournament.season,
      description: tournament.description,
      competitionType: tournament.competitionType,
      tierMode: tournament.tierMode,
      tierRequirement: {
        minTier: tournament.minTier,
        maxTier: tournament.maxTier,
        minimumCp: tournament.minimumCp,
        maximumCp: tournament.maximumCp,
      },
      dates: {
        registrationOpenAt: tournament.registrationOpenAt,
        registrationCloseAt: tournament.registrationCloseAt,
        startAt: tournament.startAt,
        timezone: 'Asia/Jakarta',
      },
      capacity: {
        maxParticipants: tournament.maxParticipants,
        registeredCount: tournament._count.registrations,
        remainingSlots: Math.max(
          0,
          tournament.maxParticipants - tournament._count.registrations,
        ),
      },
      money: {
        entryFee: tournament.entryFee.toString(),
        prizePool: tournament.prizePool.toString(),
      },
      roster: {
        minRoster: tournament.minRoster,
        maxRoster: tournament.maxRoster,
        mainPlayerCount: tournament.mainPlayerCount,
        substituteCount: tournament.substituteCount,
      },
      status: tournament.status,
      prizeVerificationStatus: tournament.prizeVerificationStatus,
      isFeatured: tournament.isFeatured,
      poster: null,
      banner: null,
      rules: tournament.description,
      sponsors,
    };
  }
  async playerHome(accountId: string, gameId?: string) {
    const profile = await this.prisma.profile.findUniqueOrThrow({
      where: { accountId },
    });
    const gameProfile = await this.prisma.gameProfile.findFirstOrThrow({
      where: { accountId, gameId, status: 'ACTIVE' },
      include: { game: true, currentTier: true },
    });
    const season = await this.prisma.season.findFirst({
      where: {
        gameId: gameProfile.gameId,
        regionId: profile.regionId ?? undefined,
        status: 'ACTIVE',
      },
      orderBy: { endAt: 'asc' },
    });
    const teamMember = await this.prisma.teamMember.findFirst({
      where: { accountId, gameId: gameProfile.gameId, status: 'ACTIVE' },
      include: { team: { include: { currentTier: true } } },
    });
    const all = await this.publicTournaments(
      { gameId: gameProfile.gameId, regionId: profile.regionId ?? undefined },
      3,
    );
    return {
      viewer: { displayName: profile.displayName },
      activeGameProfile: {
        id: gameProfile.id,
        game: { id: gameProfile.game.id, name: gameProfile.game.name },
        ign: gameProfile.ign,
        primaryRole: gameProfile.primaryRoleId,
        secondaryRole: gameProfile.secondaryRoleId,
        openToTeam: gameProfile.openToTeam,
      },
      competitive: {
        cp: gameProfile.competitiveCpCached,
        tier: gameProfile.currentTier?.name ?? null,
        rank: gameProfile.currentRankCached ?? null,
      },
      activeSeason: season
        ? { id: season.id, name: season.name, endAt: season.endAt }
        : null,
      relevantTournaments: all.map((t) => this.card(t)),
      pendingChallenge: null,
      recentAchievement: null,
      teamSummary: teamMember
        ? {
            id: teamMember.team.id,
            name: teamMember.team.name,
            tier: teamMember.team.currentTier?.name ?? null,
            role: teamMember.role,
          }
        : null,
      unreadNotificationCount: await this.prisma.notification.count({
        where: { accountId, readAt: null },
      }),
    };
  }
  async createPlayerProfile(
    accountId: string,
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
    const capability = await this.prisma.accountCapability.findUnique({
      where: { accountId_capability: { accountId, capability: 'PLAYER' } },
    });
    if (!capability)
      throw new UnauthorizedException('Player capability required.');
    await this.invariants.validateGameProfileRoles(
      body.gameId,
      body.primaryRoleId,
      body.secondaryRoleId,
    );
    return this.prisma.$transaction(async (tx) => {
      await tx.profile.upsert({
        where: { accountId },
        update: { displayName: body.displayName, regionId: body.regionId },
        create: {
          accountId,
          displayName: body.displayName,
          regionId: body.regionId,
        },
      });
      return tx.gameProfile.upsert({
        where: { accountId_gameId: { accountId, gameId: body.gameId } },
        update: {
          ign: body.ign,
          gameUid: body.gameUid,
          gameUidPublic: false,
          primaryRoleId: body.primaryRoleId,
          secondaryRoleId: body.secondaryRoleId,
          openToTeam: body.openToTeam ?? false,
        },
        create: {
          accountId,
          gameId: body.gameId,
          ign: body.ign,
          gameUid: body.gameUid,
          gameUidPublic: false,
          primaryRoleId: body.primaryRoleId,
          secondaryRoleId: body.secondaryRoleId,
          openToTeam: body.openToTeam ?? false,
        },
      });
    });
  }
}
