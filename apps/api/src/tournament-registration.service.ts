import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, PrizeStatus } from '@prisma/client';
import { PrismaService } from './prisma.service';

type PrismaTx = Prisma.TransactionClient;
type RegistrableTournament = Prisma.TournamentGetPayload<{
  include: { minTier: true; maxTier: true };
}>;
type TierWindow = {
  minimumCp: number | null;
  maximumCp: number | null;
  minTier: { rankOrder: number } | null;
  maxTier: { rankOrder: number } | null;
};

const publicPrizeStatuses: PrizeStatus[] = [
  PrizeStatus.VERIFIED,
  PrizeStatus.NOT_REQUIRED,
];

@Injectable()
export class TournamentRegistrationService {
  constructor(private readonly prisma: PrismaService) {}

  private assertRegistrationWindow<
    T extends {
      status: string;
      prizeVerificationStatus: PrizeStatus;
      registrationOpenAt: Date;
      registrationCloseAt: Date;
    },
  >(tournament: T | null): T {
    const now = new Date();
    if (
      !tournament ||
      tournament.status !== 'PUBLISHED' ||
      !publicPrizeStatuses.includes(tournament.prizeVerificationStatus) ||
      tournament.registrationOpenAt > now ||
      tournament.registrationCloseAt <= now
    )
      throw new NotFoundException('REGISTRATION CLOSED');
    return tournament;
  }

  private assertRosterComposition(
    tournament: RegistrableTournament,
    main: string[],
    substitutes: string[],
  ) {
    const ids = [...main, ...substitutes];
    if (new Set(ids).size !== ids.length)
      throw new BadRequestException('DUPLICATE ROSTER MEMBER');
    if (
      main.length !== (tournament.mainPlayerCount ?? main.length) ||
      substitutes.length > (tournament.substituteCount ?? 0) ||
      ids.length < (tournament.minRoster ?? 1) ||
      ids.length > (tournament.maxRoster ?? ids.length)
    )
      throw new BadRequestException('INVALID_ROSTER_CONFIGURATION');
  }

  private async resolveRosterProfiles(
    tx: PrismaTx,
    tournament: RegistrableTournament,
    teamId: string,
    ids: string[],
  ) {
    const profiles = await tx.gameProfile.findMany({
      where: {
        id: { in: ids },
        gameId: tournament.gameId,
        status: 'ACTIVE',
        account: {
          memberships: {
            some: { teamId, gameId: tournament.gameId, status: 'ACTIVE' },
          },
        },
      },
      include: { currentTier: true },
    });
    if (profiles.length !== ids.length)
      throw new BadRequestException(
        'ROSTER MEMBERS MUST BE ACTIVE TEAM MEMBERS',
      );
    return profiles;
  }

  private assertMembersEligible(
    tournament: TierWindow,
    profiles: Array<{
      competitiveCpCached: number;
      currentTier: { rankOrder: number } | null;
    }>,
  ) {
    const reason = this.eligibilityReasons(tournament, profiles);
    if (reason) throw new ForbiddenException(reason);
  }

  private eligibilityReasons(
    tournament: TierWindow,
    profiles: Array<{
      ign?: string;
      competitiveCpCached: number;
      currentTier: { rankOrder: number } | null;
    }>,
  ) {
    const offenders = profiles.filter(
      (profile) =>
        (tournament.minimumCp !== null &&
          profile.competitiveCpCached < tournament.minimumCp) ||
        (tournament.maximumCp !== null &&
          profile.competitiveCpCached > tournament.maximumCp) ||
        (tournament.minTier &&
          (!profile.currentTier ||
            profile.currentTier.rankOrder < tournament.minTier.rankOrder)) ||
        (tournament.maxTier &&
          (!profile.currentTier ||
            profile.currentTier.rankOrder > tournament.maxTier.rankOrder)),
    );
    return offenders.length
      ? `NOT ELIGIBLE (${offenders
          .map((profile) => profile.ign ?? 'member')
          .join(', ')})`
      : null;
  }

  private async assertNoDuplicateTeamRegistration(
    tx: PrismaTx,
    tournamentId: string,
    teamId: string,
  ) {
    const existing = await tx.tournamentRegistration.findUnique({
      where: { tournamentId_teamId: { tournamentId, teamId } },
    });
    if (existing && !['CANCELLED', 'REJECTED'].includes(existing.status))
      throw new ConflictException('TEAM IS ALREADY REGISTERED');
  }

  private async assertCapacity(
    tx: PrismaTx,
    tournament: RegistrableTournament,
  ) {
    const used = await tx.tournamentRegistration.count({
      where: {
        tournamentId: tournament.id,
        status: { notIn: ['CANCELLED', 'REJECTED'] },
      },
    });
    if (used >= tournament.maxParticipants)
      throw new ConflictException('TOURNAMENT FULL');
    return used;
  }

  private async validateTeamRegistration(
    tx: PrismaTx,
    tournament: RegistrableTournament,
    teamId: string,
    main: string[],
    substitutes: string[],
  ) {
    const team = await tx.team.findUnique({ where: { id: teamId } });
    if (!team || team.status !== 'APPROVED')
      throw new ForbiddenException('APPROVED TEAM REQUIRED');
    if (team.gameId !== tournament.gameId)
      throw new BadRequestException(
        'TEAM GAME DOES NOT MATCH TOURNAMENT GAME.',
      );
    this.assertRosterComposition(tournament, main, substitutes);
    const profiles = await this.resolveRosterProfiles(tx, tournament, teamId, [
      ...main,
      ...substitutes,
    ]);
    this.assertMembersEligible(tournament, profiles);
    await this.assertNoDuplicateTeamRegistration(tx, tournament.id, teamId);
    await this.assertCapacity(tx, tournament);
    return { team, profiles };
  }

  private registrationState(tournament: RegistrableTournament) {
    const paid = tournament.entryFee.greaterThan(0);
    return {
      status: paid ? ('PENDING_PAYMENT' as const) : ('CONFIRMED' as const),
      paymentStatus: paid ? ('PENDING' as const) : ('NOT_REQUIRED' as const),
      paymentExpiresAt: paid ? new Date(Date.now() + 86400000) : null,
      paid,
    };
  }

  async registerSoloTournament(accountId: string, slug: string) {
    return this.prisma.$transaction(
      async (tx) => {
        const tournament = this.assertRegistrationWindow(
          await tx.tournament.findFirst({
            where: { slug },
            include: {
              minTier: true,
              maxTier: true,
              game: { select: { name: true, supportsRoles: true } },
            },
          }),
        );
        if (tournament.competitionType !== 'SOLO')
          throw new BadRequestException('TEAM REGISTRATION COMING SOON');
        const playerCapability = await tx.accountCapability.findUnique({
          where: { accountId_capability: { accountId, capability: 'PLAYER' } },
        });
        if (!playerCapability)
          throw new ForbiddenException('PLAYER CAPABILITY REQUIRED');
        const profile = await tx.gameProfile.findUnique({
          where: { accountId_gameId: { accountId, gameId: tournament.gameId } },
          include: { primaryRole: true, currentTier: true },
        });
        if (!profile || profile.status !== 'ACTIVE')
          throw new ForbiddenException('NO GAME PROFILE FOR TOURNAMENT');
        const player = await tx.profile.findUnique({ where: { accountId } });
        if (!player?.displayName.trim())
          throw new ForbiddenException('PROFILE INCOMPLETE');
        if (tournament.game.supportsRoles && !profile.primaryRoleId)
          throw new ForbiddenException('PROFILE INCOMPLETE');
        this.assertMembersEligible(tournament, [profile]);
        const existing = await tx.tournamentRegistration.findUnique({
          where: {
            tournamentId_accountId: {
              tournamentId: tournament.id,
              accountId,
            },
          },
        });
        if (existing) throw new ConflictException('YOU ARE ALREADY REGISTERED');
        await this.assertCapacity(tx, tournament);
        const state = this.registrationState(tournament);
        const registration = await tx.tournamentRegistration.create({
          data: {
            tournamentId: tournament.id,
            accountId,
            gameProfileId: profile.id,
            registeredBy: accountId,
            status: state.status,
            paymentStatus: state.paymentStatus,
            paymentExpiresAt: state.paymentExpiresAt,
          },
        });
        return {
          id: registration.id,
          tournament: { slug: tournament.slug, name: tournament.name },
          ign: profile.ign,
          game: tournament.game.name,
          status: registration.status,
          paymentStatus: registration.paymentStatus,
          registeredAt: registration.registeredAt,
          paymentContact: state.paid
            ? (process.env.PINTOO_ADMIN_WHATSAPP ?? null)
            : null,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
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
    return this.prisma.$transaction(
      async (tx) => {
        const tournament = this.assertRegistrationWindow(
          await tx.tournament.findFirst({
            where: { slug },
            include: { minTier: true, maxTier: true },
          }),
        );
        if (tournament.competitionType !== 'SQUAD')
          throw new BadRequestException('SQUAD REGISTRATION REQUIRED');
        const teamId = body.teamId ?? '';
        const membership = await tx.teamMember.findFirst({
          where: {
            accountId,
            teamId,
            gameId: tournament.gameId,
            status: 'ACTIVE',
            role: 'LEADER',
          },
        });
        if (!membership)
          throw new ForbiddenException('ASK YOUR TEAM LEADER TO REGISTER');
        const main = body.mainGameProfileIds ?? [];
        const substitutes = body.substituteGameProfileIds ?? [];
        const { team } = await this.validateTeamRegistration(
          tx,
          tournament,
          teamId,
          main,
          substitutes,
        );
        const state = this.registrationState(tournament);
        const registration = await tx.tournamentRegistration.create({
          data: {
            tournamentId: tournament.id,
            teamId,
            registeredBy: accountId,
            status: state.status,
            paymentStatus: state.paymentStatus,
            paymentExpiresAt: state.paymentExpiresAt,
            tournamentRoster: {
              create: {
                members: {
                  create: [
                    ...main.map((gameProfileId) => ({
                      gameProfileId,
                      rosterType: 'MAIN' as const,
                    })),
                    ...substitutes.map((gameProfileId) => ({
                      gameProfileId,
                      rosterType: 'SUBSTITUTE' as const,
                    })),
                  ],
                },
              },
            },
          },
        });
        return {
          id: registration.id,
          team: team.name,
          status: registration.status,
          paymentStatus: registration.paymentStatus,
          registeredAt: registration.registeredAt,
          paymentContact: state.paid
            ? (process.env.PINTOO_ADMIN_WHATSAPP ?? null)
            : null,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  async adminRegisterTeam(
    actorAccountId: string,
    tournamentId: string,
    body: {
      teamId?: string;
      mainGameProfileIds?: string[];
      substituteGameProfileIds?: string[];
    },
  ) {
    return this.prisma.$transaction(
      async (tx) => {
        const tournament = this.assertRegistrationWindow(
          await tx.tournament.findFirst({
            where: { id: tournamentId },
            include: { minTier: true, maxTier: true },
          }),
        );
        if (!['SQUAD', 'TEAM'].includes(tournament.competitionType))
          throw new BadRequestException(
            'ONLY ROSTER/TEAM TOURNAMENTS ACCEPT TEAM REGISTRATIONS',
          );
        const teamId = body.teamId ?? '';
        const main = body.mainGameProfileIds ?? [];
        const substitutes = body.substituteGameProfileIds ?? [];
        const { team } = await this.validateTeamRegistration(
          tx,
          tournament,
          teamId,
          main,
          substitutes,
        );
        const state = this.registrationState(tournament);
        const registration = await tx.tournamentRegistration.create({
          data: {
            tournamentId: tournament.id,
            teamId,
            registeredBy: actorAccountId,
            status: state.status,
            paymentStatus: state.paymentStatus,
            paymentExpiresAt: state.paymentExpiresAt,
            tournamentRoster: {
              create: {
                members: {
                  create: [
                    ...main.map((gameProfileId) => ({
                      gameProfileId,
                      rosterType: 'MAIN' as const,
                    })),
                    ...substitutes.map((gameProfileId) => ({
                      gameProfileId,
                      rosterType: 'SUBSTITUTE' as const,
                    })),
                  ],
                },
              },
            },
          },
        });
        await tx.auditLog.create({
          data: {
            actorAccountId,
            action: 'TEAM_ADMIN_REGISTERED_TO_TOURNAMENT',
            entityType: 'TEAM',
            entityId: teamId,
            afterData: {
              tournamentId: tournament.id,
              tournamentName: tournament.name,
              registrationId: registration.id,
              mainGameProfileIds: main,
              substituteGameProfileIds: substitutes,
            },
          },
        });
        return {
          id: registration.id,
          team: team.name,
          tournament: { id: tournament.id, name: tournament.name },
          status: registration.status,
          paymentStatus: registration.paymentStatus,
          registeredAt: registration.registeredAt,
          paymentContact: state.paid
            ? (process.env.PINTOO_ADMIN_WHATSAPP ?? null)
            : null,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  private async loadApprovedTeam(teamId: string) {
    const team = await this.prisma.team.findUnique({
      where: { id: teamId },
      include: { game: { select: { id: true, name: true } } },
    });
    if (!team) throw new NotFoundException('Team not found.');
    return team;
  }

  async eligibleTournamentsForTeam(teamId: string) {
    const team = await this.loadApprovedTeam(teamId);
    const now = new Date();
    const tournaments = await this.prisma.tournament.findMany({
      where: {
        gameId: team.gameId,
        status: 'PUBLISHED',
        prizeVerificationStatus: { in: publicPrizeStatuses },
        competitionType: { in: ['SQUAD', 'TEAM'] },
        registrationOpenAt: { lte: now },
        registrationCloseAt: { gt: now },
      },
      include: {
        game: { select: { name: true } },
        _count: {
          select: {
            registrations: {
              where: { status: { notIn: ['CANCELLED', 'REJECTED'] } },
            },
          },
        },
      },
      orderBy: { registrationCloseAt: 'asc' },
    });
    const registered = await this.prisma.tournamentRegistration.findMany({
      where: { teamId, status: { notIn: ['CANCELLED', 'REJECTED'] } },
      select: { tournamentId: true },
    });
    const blocked = new Set(registered.map((item) => item.tournamentId));
    return tournaments
      .filter((tournament) => !blocked.has(tournament.id))
      .filter(
        (tournament) =>
          tournament._count.registrations < tournament.maxParticipants,
      )
      .map((tournament) => ({
        id: tournament.id,
        name: tournament.name,
        game: tournament.game.name,
        competitionType: tournament.competitionType,
        tierMode: tournament.tierMode,
        minTier: tournament.minTierId,
        maxTier: tournament.maxTierId,
        minimumCp: tournament.minimumCp,
        maximumCp: tournament.maximumCp,
        entryFee: tournament.entryFee.toString(),
        registeredCount: tournament._count.registrations,
        maxParticipants: tournament.maxParticipants,
        remainingSlots:
          tournament.maxParticipants - tournament._count.registrations,
        registrationCloseAt: tournament.registrationCloseAt,
        startAt: tournament.startAt,
        rosterConfig: {
          minRoster: tournament.minRoster,
          maxRoster: tournament.maxRoster,
          mainPlayerCount: tournament.mainPlayerCount,
          substituteCount: tournament.substituteCount,
        },
      }));
  }

  async teamEligibility(teamId: string, tournamentId: string) {
    const team = await this.loadApprovedTeam(teamId);
    const tournament = await this.prisma.tournament.findFirst({
      where: { id: tournamentId },
      include: {
        minTier: { select: { name: true, rankOrder: true } },
        maxTier: { select: { name: true, rankOrder: true } },
        game: { select: { name: true } },
        region: { select: { name: true } },
        _count: {
          select: {
            registrations: {
              where: { status: { notIn: ['CANCELLED', 'REJECTED'] } },
            },
          },
        },
      },
    });
    if (!tournament) throw new NotFoundException('Tournament not found.');
    const reasons: string[] = [];
    const now = new Date();
    const windowOpen =
      tournament.status === 'PUBLISHED' &&
      publicPrizeStatuses.includes(tournament.prizeVerificationStatus) &&
      tournament.registrationOpenAt <= now &&
      tournament.registrationCloseAt > now;
    if (tournament.competitionType === 'SOLO')
      reasons.push('SOLO TOURNAMENTS DO NOT ACCEPT TEAM REGISTRATIONS.');
    if (['DUO'].includes(tournament.competitionType))
      reasons.push('THIS TOURNAMENT USES INDIVIDUAL REGISTRATION.');
    if (!windowOpen)
      reasons.push('REGISTRATION IS NOT OPEN FOR THIS TOURNAMENT.');
    if (team.status !== 'APPROVED')
      reasons.push('TEAM MUST BE APPROVED BEFORE REGISTRATION.');
    if (team.gameId !== tournament.gameId)
      reasons.push('TEAM GAME DOES NOT MATCH TOURNAMENT GAME.');
    const duplicate = await this.prisma.tournamentRegistration.findFirst({
      where: {
        tournamentId,
        teamId,
        status: { notIn: ['CANCELLED', 'REJECTED'] },
      },
    });
    if (duplicate)
      reasons.push('TEAM IS ALREADY REGISTERED TO THIS TOURNAMENT.');
    const capacityAvailable =
      tournament._count.registrations < tournament.maxParticipants;
    if (!capacityAvailable) reasons.push('TOURNAMENT IS FULL.');
    const members = await this.prisma.teamMember.findMany({
      where: { teamId, gameId: team.gameId, status: 'ACTIVE' },
      orderBy: [{ role: 'asc' }, { joinedAt: 'asc' }],
      include: {
        account: { include: { profile: { select: { displayName: true } } } },
      },
    });
    const profiles = await this.prisma.gameProfile.findMany({
      where: {
        accountId: { in: members.map((member) => member.accountId) },
        gameId: team.gameId,
        status: 'ACTIVE',
      },
      include: {
        primaryRole: { select: { name: true } },
        currentTier: { select: { name: true, rankOrder: true } },
      },
    });
    const profileByAccount = new Map(
      profiles.map((profile) => [profile.accountId, profile]),
    );
    const roster = members
      .map((member) => {
        const profile = profileByAccount.get(member.accountId);
        if (!profile) return null;
        const offender = this.eligibilityReasons(tournament, [profile]);
        return {
          gameProfileId: profile.id,
          accountId: member.accountId,
          displayName:
            member.account.profile?.displayName ?? member.account.email,
          role: member.role,
          ign: profile.ign,
          primaryRole: profile.primaryRole?.name ?? null,
          tier: profile.currentTier?.name ?? null,
          cp: profile.competitiveCpCached,
          eligible: !offender,
          ineligibleReason: offender,
        };
      })
      .filter(Boolean) as Array<{
      gameProfileId: string;
      accountId: string;
      displayName: string;
      role: string;
      ign: string;
      primaryRole: string | null;
      tier: string | null;
      cp: number;
      eligible: boolean;
      ineligibleReason: string | null;
    }>;
    const paid = tournament.entryFee.greaterThan(0);
    return {
      team: {
        id: team.id,
        name: team.name,
        game: team.game.name,
        status: team.status,
      },
      tournament: {
        id: tournament.id,
        name: tournament.name,
        game: tournament.game.name,
        region: tournament.region.name,
        competitionType: tournament.competitionType,
        tierMode: tournament.tierMode,
        minTier: tournament.minTier?.name ?? null,
        maxTier: tournament.maxTier?.name ?? null,
        minimumCp: tournament.minimumCp,
        maximumCp: tournament.maximumCp,
        entryFee: tournament.entryFee.toString(),
        paid,
        registeredCount: tournament._count.registrations,
        maxParticipants: tournament.maxParticipants,
        remainingSlots: Math.max(
          0,
          tournament.maxParticipants - tournament._count.registrations,
        ),
      },
      rosterConfig: {
        minRoster: tournament.minRoster,
        maxRoster: tournament.maxRoster,
        mainPlayerCount: tournament.mainPlayerCount,
        substituteCount: tournament.substituteCount,
      },
      members: roster,
      eligible: reasons.length === 0,
      reasons,
    };
  }
}
