import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from './prisma.service';
import { PrizeStatus, TournamentStatus } from '@prisma/client';

@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService) {}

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
  async pendingRegistrations() {
    const items = await this.prisma.tournamentRegistration.findMany({
      where: { status: 'PENDING_PAYMENT' },
      orderBy: { registeredAt: 'asc' },
      include: {
        tournament: { select: { name: true, slug: true } },
        gameProfile: { select: { ign: true } },
        account: { select: { email: true } },
      },
    });
    return items.map((item) => ({
      id: item.id,
      tournament: item.tournament,
      ign: item.gameProfile?.ign ?? null,
      email: item.account?.email ?? null,
      registeredAt: item.registeredAt,
      paymentStatus: item.paymentStatus,
    }));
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
        ...(status
          ? { status }
          : {
              status: {
                in: [TournamentStatus.SUBMITTED, TournamentStatus.IN_REVIEW],
              },
            }),
      },
      orderBy: { updatedAt: 'asc' },
      include: {
        game: { select: { name: true } },
        region: { select: { name: true } },
        organizer: {
          select: { email: true, profile: { select: { displayName: true } } },
        },
      },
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
        email: item.organizer.email,
        displayName: item.organizer.profile?.displayName ?? null,
      },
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
}
