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
import { TournamentRegistrationService } from './tournament-registration.service';
import { MediaService } from './media.service';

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
    private readonly registrations: TournamentRegistrationService,
    private readonly media: MediaService,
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
    organizer?: {
      email?: string;
      profile: {
        displayName: string | null;
        avatarAssetId: string | null;
      } | null;
    } | null;
    bannerMediaId?: string | null;
    posterMediaId?: string | null;
    _count?: { registrations: number };
  }) {
    return {
      id: t.id,
      slug: t.slug,
      name: t.name,
      game: t.game,
      region: t.region,
      organizerName: t.organizer?.profile?.displayName ?? null,
      organizerLogoUrl: t.organizer?.profile?.avatarAssetId
        ? `/media/${t.organizer.profile.avatarAssetId}`
        : null,
      artwork: t.posterMediaId ? `/media/${t.posterMediaId}` : null,
      posterUrl: t.posterMediaId ? `/media/${t.posterMediaId}` : null,
      bannerUrl: t.bannerMediaId ? `/media/${t.bannerMediaId}` : null,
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
        organizer: {
          select: {
            profile: { select: { displayName: true, avatarAssetId: true } },
          },
        },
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
  async tournamentDetail(slug: string, viewerAccountId?: string | null) {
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
        organizer: {
          select: {
            profile: { select: { displayName: true, avatarAssetId: true } },
          },
        },
        _count: { select: { registrations: true } },
      },
    });
    if (!tournament) throw new NotFoundException('Tournament not found.');
    const registeredTeams = await this.prisma.tournamentRegistration.findMany({
      where: {
        tournamentId: tournament.id,
        teamId: { not: null },
        status: { in: ['CONFIRMED', 'PAYMENT_CONFIRMED'] },
      },
      orderBy: { registeredAt: 'asc' },
      take: 30,
      select: {
        team: {
          select: {
            id: true,
            name: true,
            logoMediaId: true,
          },
        },
      },
    });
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
        displayName: tournament.organizer?.profile?.displayName ?? null,
        logoUrl: tournament.organizer?.profile?.avatarAssetId
          ? `/media/${tournament.organizer.profile.avatarAssetId}`
          : null,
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
      poster: tournament.posterMediaId
        ? `/media/${tournament.posterMediaId}`
        : null,
      banner: tournament.bannerMediaId
        ? `/media/${tournament.bannerMediaId}`
        : null,
      posterUrl: tournament.posterMediaId
        ? `/media/${tournament.posterMediaId}`
        : null,
      bannerUrl: tournament.bannerMediaId
        ? `/media/${tournament.bannerMediaId}`
        : null,
      rules: tournament.description,
      registeredTeamsPreview: registeredTeams
        .filter((registration) => registration.team)
        .map((registration) => ({
          id: registration.team!.id,
          name: registration.team!.name,
          logoUrl: this.media.url(registration.team!.logoMediaId),
        })),
      sponsors,
      myRegistration: viewerAccountId
        ? await (async () => {
            const mine = await this.prisma.tournamentRegistration.findFirst({
              where: {
                tournamentId: tournament.id,
                OR: [
                  { accountId: viewerAccountId },
                  {
                    team: {
                      members: {
                        some: { accountId: viewerAccountId, status: 'ACTIVE' },
                      },
                    },
                  },
                ],
              },
              include: { team: { select: { name: true } } },
            });
            return mine
              ? {
                  id: mine.id,
                  status: mine.status,
                  paymentStatus: mine.paymentStatus,
                  teamName: mine.team?.name ?? null,
                }
              : null;
          })()
        : null,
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
            status: teamMember.team.status,
            tier: teamMember.team.currentTier?.name ?? null,
            role: teamMember.role,
          }
        : null,
      unreadNotificationCount: await this.prisma.notification.count({
        where: { accountId, readAt: null },
      }),
    };
  }
  async playerTeam(accountId: string, gameId?: string) {
    const profiles = await this.prisma.gameProfile.findMany({
      where: { accountId, status: 'ACTIVE' },
      include: { game: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'asc' },
    });
    const activeProfile =
      profiles.find((profile) => profile.gameId === gameId) ?? profiles[0];
    if (!activeProfile)
      throw new NotFoundException('Active game profile not found.');
    const membership = await this.prisma.teamMember.findFirst({
      where: { accountId, gameId: activeProfile.gameId, status: 'ACTIVE' },
      include: {
        team: {
          include: {
            game: { select: { id: true, name: true } },
            region: { select: { id: true, name: true } },
            currentTier: { select: { name: true } },
            members: {
              where: { status: 'ACTIVE' },
              orderBy: [{ role: 'asc' }, { joinedAt: 'asc' }],
              include: {
                account: {
                  include: {
                    profile: { select: { displayName: true } },
                    gameProfiles: {
                      where: { gameId: activeProfile.gameId, status: 'ACTIVE' },
                      include: {
                        primaryRole: { select: { name: true } },
                        currentTier: { select: { name: true } },
                      },
                    },
                  },
                },
              },
            },
            tournamentRegistrations: {
              where: {
                status: {
                  in: ['PENDING_PAYMENT', 'PAYMENT_CONFIRMED', 'CONFIRMED'],
                },
                tournament: { startAt: { gte: new Date() } },
              },
              orderBy: { tournament: { startAt: 'asc' } },
              take: 1,
              include: {
                tournament: {
                  select: { slug: true, name: true, startAt: true },
                },
              },
            },
          },
        },
      },
    });
    return {
      gameProfiles: profiles.map((profile) => ({
        id: profile.gameId,
        name: profile.game.name,
        ign: profile.ign,
      })),
      activeGameId: activeProfile.gameId,
      openToTeam: activeProfile.openToTeam,
      team: membership
        ? {
            id: membership.team.id,
            name: membership.team.name,
            status: membership.team.status,
            logoUrl: membership.team.logoMediaId
              ? `/media/${membership.team.logoMediaId}`
              : null,
            game: membership.team.game,
            region: membership.team.region,
            tier: membership.team.currentTier?.name ?? null,
            cp: membership.team.competitiveCpCached,
            rank: null,
            viewerRole: membership.role,
            members: membership.team.members.map((member) => {
              const gameProfile = member.account.gameProfiles[0];
              return {
                id: member.accountId,
                displayName:
                  member.account.profile?.displayName ?? 'PINTOO Player',
                ign: gameProfile?.ign ?? 'Unknown',
                role: member.role,
                primaryRole: gameProfile?.primaryRole?.name ?? null,
                tier: gameProfile?.currentTier?.name ?? null,
                avatar: null,
              };
            }),
            upcomingTournament: membership.team.tournamentRegistrations[0]
              ? {
                  slug: membership.team.tournamentRegistrations[0].tournament
                    .slug,
                  name: membership.team.tournamentRegistrations[0].tournament
                    .name,
                  startAt:
                    membership.team.tournamentRegistrations[0].tournament
                      .startAt,
                  status: membership.team.tournamentRegistrations[0].status,
                }
              : null,
            legacySummary: null,
          }
        : null,
    };
  }
  async registerSoloTournament(accountId: string, slug: string) {
    return this.registrations.registerSoloTournament(accountId, slug);
  }
  async squadRegistrationContext(accountId: string, slug: string) {
    const tournament = await this.prisma.tournament.findFirst({
      where: { slug, status: 'PUBLISHED' },
      select: {
        gameId: true,
        competitionType: true,
        minRoster: true,
        maxRoster: true,
        mainPlayerCount: true,
        substituteCount: true,
      },
    });
    if (!tournament || tournament.competitionType !== 'SQUAD')
      throw new NotFoundException('SQUAD REGISTRATION UNAVAILABLE');
    const membership = await this.prisma.teamMember.findFirst({
      where: {
        accountId,
        gameId: tournament.gameId,
        status: 'ACTIVE',
        role: 'LEADER',
        team: { status: 'APPROVED' },
      },
      include: {
        team: {
          include: {
            members: {
              where: { status: 'ACTIVE', gameId: tournament.gameId },
              include: {
                account: {
                  include: {
                    gameProfiles: {
                      where: { gameId: tournament.gameId, status: 'ACTIVE' },
                      include: { primaryRole: true, currentTier: true },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });
    if (!membership) {
      const memberOnly = await this.prisma.teamMember.findFirst({
        where: {
          accountId,
          gameId: tournament.gameId,
          status: 'ACTIVE',
          team: { status: 'APPROVED' },
        },
      });
      return {
        leader: false,
        memberOnly: Boolean(memberOnly),
        message: memberOnly ? 'TEAM LEADER REQUIRED' : 'APPROVED TEAM REQUIRED',
        roster: null,
        team: null,
      };
    }
    return {
      leader: true,
      memberOnly: false,
      message: null,
      roster: {
        minRoster: tournament.minRoster,
        maxRoster: tournament.maxRoster,
        mainPlayerCount: tournament.mainPlayerCount,
        substituteCount: tournament.substituteCount,
      },
      team: {
        id: membership.team.id,
        name: membership.team.name,
        members: membership.team.members
          .map((member) => {
            const profile = member.account.gameProfiles[0];
            return {
              gameProfileId: profile?.id ?? null,
              ign: profile?.ign ?? member.account.email,
              role: profile?.primaryRole?.name ?? null,
              tier: profile?.currentTier?.name ?? null,
            };
          })
          .filter((member) => member.gameProfileId),
      },
    };
  }
  async registerSquadTournament(
    accountId: string,
    slug: string,
    body: {
      teamId?: string;
      mainGameProfileIds?: string[];
      substituteGameProfileIds?: string[];
    },
  ) {
    return this.registrations.registerSquadTournament(accountId, slug, body);
  }
  async playerRegistrations(accountId: string) {
    const registrations = await this.prisma.tournamentRegistration.findMany({
      where: {
        OR: [
          { accountId },
          { team: { members: { some: { accountId, status: 'ACTIVE' } } } },
        ],
      },
      orderBy: { registeredAt: 'desc' },
      include: {
        tournament: { include: { game: { select: { name: true } } } },
        gameProfile: { select: { ign: true } },
        team: { select: { name: true } },
        tournamentRoster: {
          include: {
            members: { include: { gameProfile: { select: { ign: true } } } },
          },
        },
      },
    });
    return registrations.map((registration) => ({
      id: registration.id,
      tournament: {
        slug: registration.tournament.slug,
        name: registration.tournament.name,
        game: registration.tournament.game.name,
        startAt: registration.tournament.startAt,
      },
      ign: registration.gameProfile?.ign ?? null,
      team: registration.team?.name ?? null,
      roster:
        registration.tournamentRoster?.members.map((member) => ({
          ign: member.gameProfile.ign,
          type: member.rosterType,
        })) ?? [],
      status: registration.status,
      paymentStatus: registration.paymentStatus,
      registeredAt: registration.registeredAt,
    }));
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
