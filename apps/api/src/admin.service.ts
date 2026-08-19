import { Injectable } from '@nestjs/common';
import { PrismaService } from './prisma.service';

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
}
