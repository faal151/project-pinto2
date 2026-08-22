import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AccountStatus,
  Capability,
  EntityStatus,
  Prisma,
  PrizeStatus,
  RegistrationStatus,
  TournamentStatus,
} from '@prisma/client';
import { AuthService } from './auth.service';
import { DomainInvariantsService } from './domain-invariants.service';
import { PrismaService } from './prisma.service';

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
    private readonly invariants: DomainInvariantsService,
  ) {}

  async dashboard() {
    const now = new Date();
    const [
      players,
      organizers,
      teams,
      tournaments,
      pendingApproval,
      prizePending,
      active,
      upcoming,
      pendingTeams,
      games,
      regions,
      fee,
      activity,
    ] = await Promise.all([
      this.prisma.accountCapability.count({ where: { capability: 'PLAYER' } }),
      this.prisma.accountCapability.count({
        where: { capability: 'ORGANIZER' },
      }),
      this.prisma.team.count(),
      this.prisma.tournament.count(),
      this.prisma.tournament.count({
        where: { status: { in: ['SUBMITTED', 'IN_REVIEW'] } },
      }),
      this.prisma.tournament.count({
        where: { prizeVerificationStatus: 'PENDING' },
      }),
      this.prisma.tournament.count({ where: { status: 'IN_PROGRESS' } }),
      this.prisma.tournament.count({
        where: {
          startAt: { gt: now },
          status: { in: ['APPROVED', 'PUBLISHED'] },
        },
      }),
      this.prisma.team.count({ where: { status: 'PENDING' } }),
      this.prisma.game.count({ where: { status: 'ACTIVE' } }),
      this.prisma.region.count({ where: { isActive: true } }),
      this.prisma.platformFeeConfig.findFirst({
        where: { isActive: true },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.auditLog.findMany({
        orderBy: { createdAt: 'desc' },
        take: 5,
        select: {
          id: true,
          action: true,
          entityType: true,
          reason: true,
          createdAt: true,
        },
      }),
    ]);
    return {
      overview: { players, organizers, teams, tournaments },
      tournamentOperations: { pendingApproval, prizePending, active, upcoming },
      teamOperations: { pendingApproval: pendingTeams },
      system: {
        activeGames: games,
        activeRegions: regions,
        platformFee: fee?.percentage.toString() ?? null,
      },
      recentActivity: activity.map((item) => ({
        ...item,
        createdAt: item.createdAt.toISOString(),
      })),
    };
  }
  async updatePayment(
    id: string,
    status: 'CONFIRMED' | 'REJECTED',
    actorAccountId: string,
  ) {
    if (!['CONFIRMED', 'REJECTED'].includes(status))
      throw new BadRequestException('Invalid payment status.');
    const registration = await this.prisma.tournamentRegistration.findUnique({
      where: { id },
    });
    if (!registration || registration.status !== 'PENDING_PAYMENT')
      throw new NotFoundException('Pending registration not found.');
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.tournamentRegistration.update({
        where: { id },
        data: {
          paymentStatus: status,
          status: status === 'CONFIRMED' ? 'CONFIRMED' : 'REJECTED',
          confirmedAt: status === 'CONFIRMED' ? new Date() : null,
        },
      });
      await tx.auditLog.create({
        data: {
          actorAccountId,
          action: `PAYMENT_${status}`,
          entityType: 'TOURNAMENT_REGISTRATION',
          entityId: id,
        },
      });
      return {
        id: updated.id,
        status: updated.status,
        paymentStatus: updated.paymentStatus,
      };
    });
  }
  async pendingTournaments(status?: TournamentStatus) {
    return this.prisma.tournament.findMany({
      where: {
        ...(status ? { status } : {}),
      },
      orderBy: { updatedAt: 'asc' },
      include: {
        game: { select: { name: true } },
        region: { select: { name: true } },
        organizer: {
          select: { email: true, profile: { select: { displayName: true } } },
        },
        _count: { select: { registrations: true } },
      },
    });
  }
  async createTournament(
    actorAccountId: string,
    body: {
      name: string;
      gameId: string;
      regionId: string;
      competitionType: 'SOLO' | 'DUO' | 'SQUAD' | 'TEAM';
      description: string;
      registrationOpenAt: string;
      registrationCloseAt: string;
      startAt: string;
      maxParticipants: number;
      prizePool?: number;
      entryFee?: number;
      tierMode?: 'OPEN' | 'RANGE' | 'CP_RANGE';
      minTierId?: string | null;
      maxTierId?: string | null;
      minimumCp?: number | null;
      maximumCp?: number | null;
      minRoster?: number | null;
      maxRoster?: number | null;
      mainPlayerCount?: number | null;
      substituteCount?: number | null;
      bannerMediaId?: string | null;
      posterMediaId?: string | null;
    },
  ) {
    const open = new Date(body.registrationOpenAt),
      close = new Date(body.registrationCloseAt),
      start = new Date(body.startAt);
    if (
      !body.name.trim() ||
      !Number.isInteger(body.maxParticipants) ||
      body.maxParticipants < 1 ||
      Number.isNaN(open.getTime()) ||
      Number.isNaN(close.getTime()) ||
      Number.isNaN(start.getTime()) ||
      open >= close ||
      close > start
    )
      throw new BadRequestException('Invalid tournament data.');
    const [game, region] = await Promise.all([
      this.prisma.game.findFirst({
        where: { id: body.gameId, status: 'ACTIVE' },
      }),
      this.prisma.region.findFirst({
        where: { id: body.regionId, isActive: true },
      }),
    ]);
    if (!game || !region)
      throw new BadRequestException('Game or region unavailable.');
    const slug = `${body.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60)}-${Date.now().toString(36)}`;
    const item = await this.prisma.tournament.create({
      data: {
        name: body.name.trim(),
        slug,
        gameId: body.gameId,
        regionId: body.regionId,
        competitionType: body.competitionType,
        description: body.description.trim(),
        registrationOpenAt: open,
        registrationCloseAt: close,
        startAt: start,
        maxParticipants: body.maxParticipants,
        prizePool: body.prizePool ?? 0,
        entryFee: body.entryFee ?? 0,
        tierMode: body.tierMode ?? 'OPEN',
        minTierId: body.minTierId ?? null,
        maxTierId: body.maxTierId ?? null,
        minimumCp: body.minimumCp ?? null,
        maximumCp: body.maximumCp ?? null,
        minRoster:
          body.competitionType === 'SOLO' ? null : (body.minRoster ?? null),
        maxRoster:
          body.competitionType === 'SOLO' ? null : (body.maxRoster ?? null),
        mainPlayerCount:
          body.competitionType === 'SOLO'
            ? null
            : (body.mainPlayerCount ?? null),
        substituteCount:
          body.competitionType === 'SOLO'
            ? null
            : (body.substituteCount ?? null),
        bannerMediaId: body.bannerMediaId ?? null,
        posterMediaId: body.posterMediaId ?? null,
        createdByAccountId: actorAccountId,
        source: 'ADMIN',
        prizeVerificationStatus:
          (body.prizePool ?? 0) > 0 ? 'PENDING' : 'NOT_REQUIRED',
      },
    });
    await this.audit(actorAccountId, 'TOURNAMENT_ADMIN_CREATED', item.id);
    return item;
  }
  async updateTournament(
    actorAccountId: string,
    id: string,
    body: Parameters<AdminService['createTournament']>[1],
    reason?: string,
  ) {
    const existing = await this.prisma.tournament.findUnique({
      where: { id },
      include: { _count: { select: { registrations: true } } },
    });
    if (!existing) throw new NotFoundException('Tournament not found.');
    const bodyKeys = Object.keys(body ?? {});
    const mediaOnly =
      bodyKeys.length > 0 &&
      bodyKeys.every((key) =>
        ['bannerMediaId', 'posterMediaId', 'reason'].includes(key),
      ) &&
      bodyKeys.some((key) => ['bannerMediaId', 'posterMediaId'].includes(key));
    if (mediaOnly)
      return this.updatePublishedMedia(
        actorAccountId,
        existing,
        {
          bannerMediaId: (body as { bannerMediaId?: string | null })
            .bannerMediaId,
          posterMediaId: (body as { posterMediaId?: string | null })
            .posterMediaId,
        },
        reason,
      );
    if (existing.status === 'PUBLISHED' && !reason?.trim())
      throw new BadRequestException(
        'Reason is required for published tournament revision.',
      );
    if (
      existing._count.registrations &&
      (body.gameId !== existing.gameId ||
        body.competitionType !== existing.competitionType ||
        body.maxParticipants < existing._count.registrations)
    )
      throw new BadRequestException(
        'Unsafe tournament edit with registrations.',
      );
    const open = new Date(body.registrationOpenAt),
      close = new Date(body.registrationCloseAt),
      start = new Date(body.startAt);
    if (
      !body.name.trim() ||
      !Number.isInteger(body.maxParticipants) ||
      body.maxParticipants < 1 ||
      Number.isNaN(open.getTime()) ||
      Number.isNaN(close.getTime()) ||
      Number.isNaN(start.getTime()) ||
      open >= close ||
      close > start
    )
      throw new BadRequestException('Invalid tournament data.');
    const updated = await this.prisma.tournament.update({
      where: { id },
      data: {
        name: body.name.trim(),
        gameId: body.gameId,
        regionId: body.regionId,
        competitionType: body.competitionType,
        description: body.description.trim(),
        registrationOpenAt: open,
        registrationCloseAt: close,
        startAt: start,
        maxParticipants: body.maxParticipants,
        prizePool: body.prizePool ?? 0,
        entryFee: body.entryFee ?? 0,
        tierMode: body.tierMode ?? 'OPEN',
        minTierId: body.minTierId ?? null,
        maxTierId: body.maxTierId ?? null,
        minimumCp: body.minimumCp ?? null,
        maximumCp: body.maximumCp ?? null,
        minRoster:
          body.competitionType === 'SOLO' ? null : (body.minRoster ?? null),
        maxRoster:
          body.competitionType === 'SOLO' ? null : (body.maxRoster ?? null),
        mainPlayerCount:
          body.competitionType === 'SOLO'
            ? null
            : (body.mainPlayerCount ?? null),
        substituteCount:
          body.competitionType === 'SOLO'
            ? null
            : (body.substituteCount ?? null),
        bannerMediaId: body.bannerMediaId ?? null,
        posterMediaId: body.posterMediaId ?? null,
      },
    });
    await this.prisma.auditLog.create({
      data: {
        actorAccountId,
        action:
          existing.status === 'PUBLISHED'
            ? 'TOURNAMENT_PUBLISHED_REVISION'
            : 'TOURNAMENT_ADMIN_UPDATED',
        entityType: 'TOURNAMENT',
        entityId: id,
        beforeData: existing as never,
        afterData: updated as never,
        reason: reason?.trim() || null,
      },
    });
    return updated;
  }

  /**
   * Media-only revision: swaps/removes banner and poster without touching
   * lifecycle fields (status, publishedAt, source, organizer, creator).
   * A reason is mandatory while the tournament is PUBLISHED because the
   * change is immediately public.
   */
  private async updatePublishedMedia(
    actorAccountId: string,
    existing: {
      id: string;
      status: TournamentStatus;
      bannerMediaId: string | null;
      posterMediaId: string | null;
    },
    media: { bannerMediaId?: string | null; posterMediaId?: string | null },
    reason?: string,
  ) {
    const published = existing.status === TournamentStatus.PUBLISHED;
    if (published && !reason?.trim())
      throw new BadRequestException(
        'Reason is required for published tournament media update.',
      );
    const data: {
      bannerMediaId?: string | null;
      posterMediaId?: string | null;
    } = {};
    const changedFields: string[] = [];
    for (const [field, label] of [
      ['bannerMediaId', 'Banner'],
      ['posterMediaId', 'Poster'],
    ] as const) {
      if (media[field] === undefined) continue;
      const nextId = await this.attachTournamentImage(
        actorAccountId,
        media[field],
      );
      if ((existing[field] ?? null) !== nextId) changedFields.push(label);
      data[field] = nextId;
    }
    if (!changedFields.length)
      throw new BadRequestException('NO MEDIA CHANGES SUPPLIED.');
    const updated = await this.prisma.tournament.update({
      where: { id: existing.id },
      data,
      select: {
        id: true,
        status: true,
        publishedAt: true,
        bannerMediaId: true,
        posterMediaId: true,
      },
    });
    await this.prisma.auditLog.create({
      data: {
        actorAccountId,
        action: 'TOURNAMENT_MEDIA_UPDATED',
        entityType: 'TOURNAMENT',
        entityId: existing.id,
        beforeData: {
          bannerMediaId: existing.bannerMediaId,
          posterMediaId: existing.posterMediaId,
          status: existing.status,
        },
        afterData: {
          bannerMediaId: updated.bannerMediaId,
          posterMediaId: updated.posterMediaId,
          status: updated.status,
          changedFields,
        },
        reason: reason?.trim() || null,
      },
    });
    return updated;
  }

  /** Validates an uploaded media asset is owned by the actor and is an image. */
  private async attachTournamentImage(
    actorAccountId: string,
    mediaId?: string | null,
  ) {
    if (mediaId == null) return null;
    const asset = await this.prisma.mediaAsset.findFirst({
      where: { id: mediaId, ownerAccountId: actorAccountId },
    });
    if (!asset || !asset.mimeType.startsWith('image/'))
      throw new BadRequestException(
        'MEDIA ASSET IS NOT AN AVAILABLE IMAGE FOR THIS ACCOUNT.',
      );
    return asset.id;
  }

  private async audit(
    actorAccountId: string,
    action: string,
    entityId: string,
  ) {
    await this.prisma.auditLog.create({
      data: { actorAccountId, action, entityType: 'TOURNAMENT', entityId },
    });
  }
  async tournament(id: string) {
    const item = await this.prisma.tournament.findUnique({
      where: { id },
      include: {
        game: true,
        region: true,
        minTier: true,
        maxTier: true,
        organizer: {
          select: { email: true, profile: { select: { displayName: true } } },
        },
      },
    });
    if (!item) throw new NotFoundException('Tournament not found.');
    const audits = await this.prisma.auditLog.findMany({
      where: { entityType: 'TOURNAMENT', entityId: id },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });
    const actorIds = audits
      .map((audit) => audit.actorAccountId)
      .filter(Boolean) as string[];
    const actors = await this.prisma.account.findMany({
      where: { id: { in: actorIds } },
      include: { profile: { select: { displayName: true } } },
    });
    const actorName = new Map(
      actors.map((actor) => [
        actor.id,
        actor.profile?.displayName ?? actor.email,
      ]),
    );
    return {
      id: item.id,
      name: item.name,
      description: item.description,
      status: item.status,
      prizeVerificationStatus: item.prizeVerificationStatus,
      prizePool: item.prizePool.toString(),
      entryFee: item.entryFee.toString(),
      game: { id: item.game.id, name: item.game.name },
      region: { id: item.region.id, name: item.region.name },
      competitionType: item.competitionType,
      organizer: {
        email: item.organizer?.email ?? null,
        displayName: item.organizer?.profile?.displayName ?? null,
      },
      source: item.source,
      registrationOpenAt: item.registrationOpenAt,
      registrationCloseAt: item.registrationCloseAt,
      startAt: item.startAt,
      maxParticipants: item.maxParticipants,
      tierMode: item.tierMode,
      minTier: item.minTier?.name ?? null,
      maxTier: item.maxTier?.name ?? null,
      minimumCp: item.minimumCp,
      maximumCp: item.maximumCp,
      minRoster: item.minRoster,
      maxRoster: item.maxRoster,
      mainPlayerCount: item.mainPlayerCount,
      substituteCount: item.substituteCount,
      platformFeePercentageSnapshot:
        item.platformFeePercentageSnapshot?.toString() ?? null,
      platformFeeAmount: item.platformFeeAmount?.toString() ?? null,
      bannerUrl: item.bannerMediaId ? `/media/${item.bannerMediaId}` : null,
      posterUrl: item.posterMediaId ? `/media/${item.posterMediaId}` : null,
      organizerFeedback: item.organizerFeedback,
      internalAdminNote: item.internalAdminNote,
      auditHistory: audits.map((audit) => ({
        id: audit.id,
        action: audit.action,
        actorDisplayName: audit.actorAccountId
          ? (actorName.get(audit.actorAccountId) ?? 'Admin')
          : 'System',
        createdAt: audit.createdAt,
        reason: audit.reason,
        changedFields:
          audit.beforeData && audit.afterData
            ? Object.keys(audit.afterData as object)
                .filter(
                  (key) =>
                    JSON.stringify(
                      (audit.beforeData as Record<string, unknown>)[key],
                    ) !==
                    JSON.stringify(
                      (audit.afterData as Record<string, unknown>)[key],
                    ),
                )
                .slice(0, 12)
            : [],
      })),
    };
  }
  async reviewTournament(
    id: string,
    action: 'REVISION' | 'REJECT' | 'VERIFY_PRIZE' | 'APPROVE' | 'PUBLISH',
    actorAccountId: string,
    reason?: string,
    internalAdminNote?: string,
  ) {
    const tournament = await this.prisma.tournament.findUnique({
      where: { id },
    });
    if (!tournament) throw new NotFoundException('Tournament not found.');
    if (['REVISION', 'REJECT'].includes(action) && !reason?.trim())
      throw new BadRequestException('Reason is required.');
    const writable: TournamentStatus[] = [
      TournamentStatus.SUBMITTED,
      TournamentStatus.IN_REVIEW,
    ];
    if (action !== 'PUBLISH' && !writable.includes(tournament.status))
      throw new BadRequestException('Tournament is not pending review.');
    let data: {
      status?: TournamentStatus;
      prizeVerificationStatus?: PrizeStatus;
      organizerFeedback?: string | null;
      internalAdminNote?: string | null;
      approvedAt?: Date;
      approvedBy?: string;
      publishedAt?: Date;
    } = { internalAdminNote: internalAdminNote?.trim() || null };
    let audit = '';
    if (action === 'REVISION') {
      data = {
        ...data,
        status: TournamentStatus.REVISION_REQUESTED,
        organizerFeedback: reason!.trim(),
      };
      audit = 'TOURNAMENT_REVISION_REQUESTED';
    }
    if (action === 'REJECT') {
      data = {
        ...data,
        status: TournamentStatus.REJECTED,
        organizerFeedback: reason!.trim(),
      };
      audit = 'TOURNAMENT_REJECTED';
    }
    if (action === 'VERIFY_PRIZE') {
      data = {
        ...data,
        status: TournamentStatus.IN_REVIEW,
        prizeVerificationStatus: PrizeStatus.VERIFIED,
      };
      audit = 'PRIZE_VERIFIED';
    }
    if (action === 'APPROVE') {
      data = {
        ...data,
        status: TournamentStatus.APPROVED,
        approvedAt: new Date(),
        approvedBy: actorAccountId,
      };
      audit = 'TOURNAMENT_APPROVED';
    }
    if (action === 'PUBLISH') {
      const publishablePrizes: PrizeStatus[] = [
        PrizeStatus.VERIFIED,
        PrizeStatus.NOT_REQUIRED,
      ];
      if (
        tournament.status !== TournamentStatus.APPROVED ||
        !publishablePrizes.includes(tournament.prizeVerificationStatus)
      )
        throw new BadRequestException(
          'Tournament cannot be published until approved and prize verified.',
        );
      data = {
        ...data,
        status: TournamentStatus.PUBLISHED,
        publishedAt: new Date(),
      };
      audit = 'TOURNAMENT_PUBLISHED';
    }
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.tournament.update({ where: { id }, data });
      if (action === 'APPROVE') {
        const fee = await tx.platformFeeConfig.findFirst({
          where: { isActive: true },
          orderBy: { createdAt: 'desc' },
        });
        if (!fee)
          throw new BadRequestException(
            'Active platform fee configuration is required.',
          );
        const feeAmount = updated.prizePool.mul(fee.percentage).div(100);
        await tx.tournament.update({
          where: { id },
          data: {
            platformFeePercentageSnapshot: fee.percentage,
            platformFeeAmount: feeAmount,
          },
        });
        await tx.tournamentFeeRecord.upsert({
          where: { tournamentId: id },
          update: {
            percentageSnapshot: fee.percentage,
            prizePoolSnapshot: updated.prizePool,
            feeAmount,
          },
          create: {
            tournamentId: id,
            percentageSnapshot: fee.percentage,
            prizePoolSnapshot: updated.prizePool,
            feeAmount,
          },
        });
      }
      await tx.auditLog.create({
        data: {
          actorAccountId,
          action: audit,
          entityType: 'TOURNAMENT',
          entityId: id,
          reason: reason?.trim() || null,
        },
      });
      return updated;
    });
  }
  async returnTournamentToDraft(tournamentId: string, actorAccountId: string) {
    const tournament = await this.prisma.tournament.findUnique({
      where: { id: tournamentId },
      include: { _count: { select: { registrations: true } } },
    });
    if (!tournament) throw new NotFoundException('Tournament not found.');
    if (tournament.status !== TournamentStatus.PUBLISHED) {
      throw new BadRequestException(
        'Tournament must be PUBLISHED to return to Draft.',
      );
    }
    // Super Admin override: registrations, rosters, and payment state are
    // preserved — only the tournament lifecycle moves back to DRAFT.
    const updated = await this.prisma.$transaction(async (tx) => {
      const updatedTournament = await tx.tournament.update({
        where: { id: tournamentId },
        data: {
          status: TournamentStatus.DRAFT,
          publishedAt: null,
        },
      });
      await tx.auditLog.create({
        data: {
          actorAccountId,
          action: 'TOURNAMENT_RETURNED_TO_DRAFT',
          entityType: 'TOURNAMENT',
          entityId: tournamentId,
          reason: 'Returned to Draft by Super Admin',
          beforeData: {
            status: tournament.status,
            publishedAt: tournament.publishedAt,
          },
          afterData: {
            status: updatedTournament.status,
            publishedAt: null,
            registrationCount: tournament._count.registrations,
          },
        },
      });
      return updatedTournament;
    });
    return updated;
  }

  private readonly userInclude = {
    capabilities: { select: { capability: true } },
    profile: { select: { displayName: true, avatarAssetId: true } },
    gameProfiles: {
      where: { status: 'ACTIVE' },
      include: {
        game: { select: { id: true, name: true, supportsRoles: true } },
        primaryRole: { select: { name: true } },
        secondaryRole: { select: { name: true } },
        currentTier: { select: { name: true } },
      },
    },
    memberships: {
      where: {
        status: 'ACTIVE',
        team: { status: { in: ['PENDING', 'APPROVED'] as never[] } },
      },
      include: {
        team: { select: { id: true, name: true, gameId: true } },
      },
    },
  } satisfies Prisma.AccountInclude;

  private userDto(
    account: {
      id: string;
      email: string;
      status: AccountStatus;
      createdAt: Date;
      capabilities: Array<{ capability: Capability }>;
      profile?: {
        displayName: string | null;
        avatarAssetId: string | null;
      } | null;
      gameProfiles?: Array<{
        id: string;
        ign: string;
        competitiveCpCached: number;
        game: { id: string; name: string; supportsRoles: boolean };
        primaryRole?: { name: string } | null;
        secondaryRole?: { name: string } | null;
        currentTier?: { name: string } | null;
      }>;
    },
    memberships: Array<{ teamId: string; teamName: string; role: string }> = [],
  ) {
    return {
      id: account.id,
      email: account.email,
      status: account.status,
      createdAt: account.createdAt,
      displayName: account.profile?.displayName ?? null,
      capabilities: account.capabilities.map((item) => item.capability),
      gameProfiles:
        account.gameProfiles?.map((profile) => ({
          id: profile.id,
          game: { id: profile.game.id, name: profile.game.name },
          ign: profile.ign,
          cp: profile.competitiveCpCached,
          tier: profile.currentTier?.name ?? null,
          primaryRole: profile.primaryRole?.name ?? null,
          secondaryRole: profile.secondaryRole?.name ?? null,
        })) ?? [],
      teamMemberships: memberships.map((membership) => ({
        teamId: membership.teamId,
        teamName: membership.teamName,
        role: membership.role,
      })),
    };
  }

  async users(filter?: string, search?: string, gameId?: string) {
    const term = search?.trim();
    const capability = ['PLAYER', 'ORGANIZER'].includes(filter ?? '')
      ? (filter as Capability)
      : null;
    const userSearchOr: Prisma.AccountWhereInput[] | undefined = term
      ? [
          { email: { contains: term, mode: 'insensitive' } },
          { profile: { displayName: { contains: term, mode: 'insensitive' } } },
          {
            gameProfiles: {
              some: { ign: { contains: term, mode: 'insensitive' as const } },
            },
          },
        ]
      : undefined;
    const where: Prisma.AccountWhereInput = {
      deletedAt: null,
      capabilities: capability ? { some: { capability } } : undefined,
      gameProfiles: gameId
        ? { some: { gameId, status: EntityStatus.ACTIVE } }
        : undefined,
      OR: userSearchOr,
    };
    const accounts = await this.prisma.account.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: this.userInclude,
    });
    return accounts.map((account) =>
      this.userDto(
        account,
        account.memberships.map((membership) => ({
          teamId: membership.team.id,
          teamName: membership.team.name,
          role: membership.role,
        })),
      ),
    );
  }

  async user(id: string) {
    const account = await this.prisma.account.findFirst({
      where: { id, deletedAt: null },
      include: {
        ...this.userInclude,
        memberships: {
          where: { status: 'ACTIVE' },
          include: {
            team: {
              select: { id: true, name: true, gameId: true, status: true },
            },
          },
        },
        tournamentRegistrations: {
          orderBy: { registeredAt: 'desc' },
          take: 20,
          include: {
            tournament: {
              select: {
                id: true,
                name: true,
                slug: true,
                startAt: true,
                competitionType: true,
              },
            },
            gameProfile: { select: { ign: true } },
            team: { select: { id: true, name: true } },
          },
        },
      },
    });
    if (!account) throw new NotFoundException('User not found.');
    const memberships = account.memberships.map((membership) => ({
      teamId: membership.team.id,
      teamName: membership.team.name,
      teamStatus: membership.team.status,
      role: membership.role,
    }));
    return {
      ...this.userDto(account, memberships),
      registrations: account.tournamentRegistrations.map((registration) => ({
        id: registration.id,
        tournament: registration.tournament,
        ign: registration.gameProfile?.ign ?? null,
        team: registration.team?.name ?? null,
        status: registration.status,
        paymentStatus: registration.paymentStatus,
        registeredAt: registration.registeredAt,
      })),
    };
  }

  async createUser(
    actorAccountId: string,
    body: {
      email?: string;
      password?: string;
      capabilities?: string[];
      displayName?: string;
    },
  ) {
    const capabilities = (body.capabilities ?? []).filter(
      (capability): capability is Capability =>
        ['PLAYER', 'ORGANIZER'].includes(capability),
    );
    if (!body.email?.trim() || !body.password)
      throw new BadRequestException('EMAIL AND INITIAL PASSWORD ARE REQUIRED.');
    if (!capabilities.length)
      throw new BadRequestException('AT LEAST ONE CAPABILITY IS REQUIRED.');
    const account = await this.auth.createAccount(
      body.email,
      body.password,
      capabilities,
    );
    if (body.displayName?.trim())
      await this.prisma.profile.create({
        data: { accountId: account.id, displayName: body.displayName.trim() },
      });
    await this.prisma.auditLog.create({
      data: {
        actorAccountId,
        action: 'USER_ADMIN_CREATED',
        entityType: 'ACCOUNT',
        entityId: account.id,
        afterData: { email: account.email, capabilities },
      },
    });
    return this.userDto(account);
  }

  async updateUser(
    actorAccountId: string,
    id: string,
    body: {
      displayName?: string;
      capabilities?: string[];
      status?: string;
      reason?: string;
    },
  ) {
    const account = await this.prisma.account.findFirst({
      where: { id, deletedAt: null },
      include: { capabilities: true },
    });
    if (!account) throw new NotFoundException('User not found.');
    const data: { status?: AccountStatus } = {};
    if (body.status !== undefined) {
      if (!['ACTIVE', 'SUSPENDED', 'DISABLED'].includes(body.status))
        throw new BadRequestException('INVALID ACCOUNT STATUS.');
      data.status = body.status as AccountStatus;
    }
    let nextCapabilities: Capability[] | null = null;
    if (body.capabilities !== undefined) {
      nextCapabilities = body.capabilities.filter(
        (capability): capability is Capability =>
          ['PLAYER', 'ORGANIZER'].includes(capability),
      );
      if (!nextCapabilities.length)
        throw new ConflictException(
          'ACCOUNT MUST KEEP AT LEAST ONE CAPABILITY.',
        );
    }
    const updated = await this.prisma.$transaction(async (tx) => {
      if (nextCapabilities) {
        await tx.accountCapability.deleteMany({ where: { accountId: id } });
        await tx.accountCapability.createMany({
          data: nextCapabilities.map((capability) => ({
            accountId: id,
            capability,
          })),
        });
      }
      if (Object.keys(data).length)
        await tx.account.update({ where: { id }, data });
      if (body.displayName !== undefined) {
        if (!body.displayName.trim())
          throw new BadRequestException('DISPLAY NAME CANNOT BE EMPTY.');
        await tx.profile.upsert({
          where: { accountId: id },
          update: { displayName: body.displayName.trim() },
          create: { accountId: id, displayName: body.displayName.trim() },
        });
      }
      return tx.account.findUniqueOrThrow({
        where: { id },
        include: { capabilities: true },
      });
    });
    await this.prisma.auditLog.create({
      data: {
        actorAccountId,
        action: 'USER_ADMIN_UPDATED',
        entityType: 'ACCOUNT',
        entityId: id,
        beforeData: {
          capabilities: account.capabilities.map((item) => item.capability),
          status: account.status,
        },
        afterData: {
          capabilities: updated.capabilities.map((item) => item.capability),
          status: updated.status,
          displayName: body.displayName,
        },
        reason: body.reason?.trim() || null,
      },
    });
    return this.userDto(updated);
  }

  async addUserGameProfile(
    actorAccountId: string,
    accountId: string,
    body: {
      gameId?: string;
      ign?: string;
      primaryRoleId?: string | null;
      secondaryRoleId?: string | null;
    },
  ) {
    const account = await this.prisma.account.findFirst({
      where: { id: accountId, deletedAt: null },
      include: { capabilities: true },
    });
    if (!account) throw new NotFoundException('User not found.');
    if (
      !account.capabilities.some(
        (item) => item.capability === Capability.PLAYER,
      )
    )
      throw new BadRequestException(
        'PLAYER CAPABILITY REQUIRED FOR GAME PROFILES.',
      );
    const gameId = body.gameId ?? '';
    const ign = body.ign?.trim() ?? '';
    if (!gameId || !ign)
      throw new BadRequestException('GAME AND IGN ARE REQUIRED.');
    await this.invariants.validateGameProfileRoles(
      gameId,
      body.primaryRoleId ?? null,
      body.secondaryRoleId ?? null,
    );
    const existing = await this.prisma.gameProfile.findUnique({
      where: { accountId_gameId: { accountId, gameId } },
    });
    if (existing && existing.status === 'ACTIVE')
      throw new ConflictException(
        'USER ALREADY HAS AN ACTIVE PROFILE FOR THIS GAME.',
      );
    const profile = await this.prisma.$transaction(async (tx) => {
      // New profiles follow domain defaults: no tier (UNRANKED) and zero CP.
      const profile = existing
        ? await tx.gameProfile.update({
            where: { id: existing.id },
            data: {
              ign,
              primaryRoleId: body.primaryRoleId ?? null,
              secondaryRoleId: body.secondaryRoleId ?? null,
              status: 'ACTIVE',
            },
          })
        : await tx.gameProfile.create({
            data: {
              accountId,
              gameId,
              ign,
              primaryRoleId: body.primaryRoleId ?? null,
              secondaryRoleId: body.secondaryRoleId ?? null,
            },
          });
      await tx.profile.upsert({
        where: { accountId },
        update: {},
        create: { accountId, displayName: account.email.split('@')[0] },
      });
      return profile;
    });
    await this.prisma.auditLog.create({
      data: {
        actorAccountId,
        action: 'USER_ADMIN_UPDATED',
        entityType: 'ACCOUNT',
        entityId: accountId,
        afterData: {
          gameProfile: { id: profile.id, gameId, ign: profile.ign },
        },
      },
    });
    return {
      id: profile.id,
      gameId: profile.gameId,
      ign: profile.ign,
      tier: 'UNRANKED',
      cp: profile.competitiveCpCached,
    };
  }

  async registrations(filter?: string, search?: string) {
    const statusMap: Record<string, RegistrationStatus[]> = {
      CONFIRMED: ['CONFIRMED', 'PAYMENT_CONFIRMED'],
      PENDING_PAYMENT: ['PENDING_PAYMENT'],
      CANCELLED: ['CANCELLED'],
      REJECTED: ['REJECTED'],
    };
    const statuses =
      filter && filter !== 'ALL' ? (statusMap[filter] ?? null) : null;
    const term = search?.trim();
    const registrationSearchOr:
      Prisma.TournamentRegistrationWhereInput[] | undefined = term
      ? [
          { tournament: { name: { contains: term, mode: 'insensitive' } } },
          { team: { name: { contains: term, mode: 'insensitive' } } },
          { gameProfile: { ign: { contains: term, mode: 'insensitive' } } },
          { account: { email: { contains: term, mode: 'insensitive' } } },
        ]
      : undefined;
    const where: Prisma.TournamentRegistrationWhereInput = {
      status: statuses ? { in: statuses } : undefined,
      OR: registrationSearchOr,
    };
    const items = await this.prisma.tournamentRegistration.findMany({
      where,
      orderBy: { registeredAt: 'desc' },
      take: 100,
      include: {
        tournament: {
          select: {
            id: true,
            name: true,
            competitionType: true,
            startAt: true,
          },
        },
        gameProfile: { select: { id: true, ign: true } },
        team: {
          select: { id: true, name: true, game: { select: { name: true } } },
        },
        account: {
          select: { email: true, profile: { select: { displayName: true } } },
        },
      },
    });
    return items.map((item) => ({
      id: item.id,
      tournament: item.tournament,
      participantType: item.teamId ? 'TEAM' : 'PLAYER',
      participantName:
        item.team?.name ??
        item.account?.profile?.displayName ??
        item.account?.email ??
        item.gameProfile?.ign ??
        'UNKNOWN',
      game: item.team?.game.name ?? null,
      ign: item.gameProfile?.ign ?? null,
      status: item.status,
      paymentStatus: item.paymentStatus,
      registeredAt: item.registeredAt,
    }));
  }
}
