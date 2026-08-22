import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { TeamStatus } from '@prisma/client';
import { PrismaService } from './prisma.service';
import { MediaService } from './media.service';

@Injectable()
export class TeamService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly media: MediaService,
  ) {}

  async create(
    accountId: string,
    body: {
      name?: string;
      gameId?: string;
      regionId?: string;
      logoMediaId?: string | null;
    },
  ) {
    const name = body.name?.trim() ?? '';
    const gameId = body.gameId ?? '';
    const regionId = body.regionId ?? '';
    if (!name || !gameId || !regionId)
      throw new BadRequestException(
        'TEAM NAME, GAME, AND REGION ARE REQUIRED.',
      );
    const [game, region] = await Promise.all([
      this.prisma.game.findFirst({ where: { id: gameId, status: 'ACTIVE' } }),
      this.prisma.region.findFirst({ where: { id: regionId, isActive: true } }),
    ]);
    if (!game || !region)
      throw new BadRequestException('SELECT A VALID GAME AND REGION.');
    const profile = await this.prisma.gameProfile.findFirst({
      where: { accountId, gameId, status: 'ACTIVE' },
    });
    if (!profile)
      throw new BadRequestException(
        'YOU NEED AN ACTIVE GAME PROFILE FOR THIS GAME.',
      );
    const existingMembership = await this.prisma.teamMember.findFirst({
      where: {
        accountId,
        gameId,
        status: 'ACTIVE',
        team: { status: { in: [TeamStatus.PENDING, TeamStatus.APPROVED] } },
      },
    });
    if (existingMembership)
      throw new ConflictException(
        'YOU ALREADY HAVE AN ACTIVE OR PENDING TEAM FOR THIS GAME.',
      );
    const normalizedName = name.toLowerCase().replace(/\s+/g, ' ');
    const duplicate = await this.prisma.team.findFirst({
      where: { gameId, regionId, normalizedName },
    });
    if (duplicate) throw new ConflictException('TEAM NAME ALREADY EXISTS.');
    const slug = `${
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 60) || 'team'
    }-${Date.now().toString(36)}`;
    return this.prisma.$transaction(async (tx) => {
      const team = await tx.team.create({
        data: {
          name,
          normalizedName,
          slug,
          gameId,
          regionId,
          leaderAccountId: accountId,
          status: TeamStatus.PENDING,
          logoMediaId: await this.media.attachable(
            accountId,
            body.logoMediaId ?? null,
          ),
        },
      });
      await tx.teamMember.create({
        data: { teamId: team.id, accountId, gameId, role: 'LEADER' },
      });
      await tx.auditLog.create({
        data: {
          actorAccountId: accountId,
          action: 'TEAM_CREATED',
          entityType: 'TEAM',
          entityId: team.id,
        },
      });
      return team;
    });
  }

  async pendingTeams() {
    return this.prisma.team.findMany({
      where: { status: TeamStatus.PENDING },
      orderBy: { createdAt: 'asc' },
      include: {
        game: { select: { name: true } },
        region: { select: { name: true } },
        leader: {
          select: {
            email: true,
            profile: { select: { displayName: true } },
          },
        },
        _count: { select: { members: true } },
      },
    });
  }

  async approve(actorAccountId: string, id: string) {
    const team = await this.prisma.team.findUnique({ where: { id } });
    if (!team) throw new NotFoundException('Team not found.');
    if (team.status !== TeamStatus.PENDING)
      throw new BadRequestException('Team is not pending approval.');
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.team.update({
        where: { id },
        data: {
          status: TeamStatus.APPROVED,
          approvedBy: actorAccountId,
          approvedAt: new Date(),
        },
      });
      await tx.auditLog.create({
        data: {
          actorAccountId,
          action: 'TEAM_APPROVED',
          entityType: 'TEAM',
          entityId: id,
        },
      });
      return updated;
    });
  }

  async reject(actorAccountId: string, id: string, reason?: string) {
    if (!reason?.trim()) throw new BadRequestException('Reason is required.');
    const team = await this.prisma.team.findUnique({ where: { id } });
    if (!team) throw new NotFoundException('Team not found.');
    if (team.status !== TeamStatus.PENDING)
      throw new BadRequestException('Team is not pending approval.');
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.team.update({
        where: { id },
        data: { status: TeamStatus.REJECTED },
      });
      await tx.auditLog.create({
        data: {
          actorAccountId,
          action: 'TEAM_REJECTED',
          entityType: 'TEAM',
          entityId: id,
          reason: reason.trim(),
        },
      });
      return updated;
    });
  }

  private readonly teamCard = {
    game: { select: { id: true, name: true } },
    region: { select: { id: true, name: true } },
    leader: {
      select: {
        id: true,
        email: true,
        profile: { select: { displayName: true } },
      },
    },
    _count: { select: { members: { where: { status: 'ACTIVE' } } } },
  } as const;

  async adminList(status?: TeamStatus, search?: string) {
    return this.prisma.team.findMany({
      where: {
        ...(status ? { status } : {}),
        ...(search?.trim()
          ? {
              OR: [
                { name: { contains: search.trim(), mode: 'insensitive' } },
                {
                  leader: {
                    OR: [
                      {
                        email: {
                          contains: search.trim(),
                          mode: 'insensitive',
                        },
                      },
                      {
                        profile: {
                          displayName: {
                            contains: search.trim(),
                            mode: 'insensitive',
                          },
                        },
                      },
                    ],
                  },
                },
              ],
            }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
      include: this.teamCard,
    });
  }

  async adminDetail(id: string) {
    const team = await this.prisma.team.findUnique({
      where: { id },
      include: {
        ...this.teamCard,
        logoMedia: { select: { id: true } },
        members: {
          where: { status: 'ACTIVE' },
          orderBy: [{ role: 'asc' }, { joinedAt: 'asc' }],
          include: {
            account: {
              include: {
                profile: { select: { displayName: true, avatarAssetId: true } },
              },
            },
          },
        },
        tournamentRegistrations: {
          orderBy: { registeredAt: 'desc' },
          include: {
            tournament: {
              select: {
                id: true,
                slug: true,
                name: true,
                startAt: true,
                status: true,
                competitionType: true,
                game: { select: { name: true } },
              },
            },
            tournamentRoster: {
              include: {
                members: {
                  include: {
                    gameProfile: {
                      select: {
                        ign: true,
                        primaryRole: { select: { name: true } },
                      },
                    },
                  },
                  orderBy: [{ rosterType: 'asc' }],
                },
              },
            },
          },
        },
      },
    });
    if (!team) throw new NotFoundException('Team not found.');
    const audits = await this.prisma.auditLog.findMany({
      where: { entityType: 'TEAM', entityId: id },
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
    const memberProfileIds = await this.prisma.gameProfile.findMany({
      where: {
        accountId: { in: team.members.map((m) => m.accountId) },
        gameId: team.gameId,
        status: 'ACTIVE',
      },
      include: {
        primaryRole: { select: { name: true } },
        currentTier: { select: { name: true } },
      },
    });
    const profileByAccount = new Map(
      memberProfileIds.map((p) => [p.accountId, p]),
    );
    return {
      id: team.id,
      name: team.name,
      slug: team.slug,
      description: team.description,
      status: team.status,
      createdAt: team.createdAt,
      approvedAt: team.approvedAt,
      logoUrl: this.media.url(team.logoMediaId),
      game: team.game,
      region: team.region,
      leader: {
        accountId: team.leader.id,
        displayName: team.leader.profile?.displayName ?? null,
        email: team.leader.email,
      },
      memberCount: team._count.members,
      members: team.members.map((member) => {
        const profile = profileByAccount.get(member.accountId);
        return {
          accountId: member.accountId,
          displayName:
            member.account.profile?.displayName ?? member.account.email,
          role: member.role,
          joinedAt: member.joinedAt,
          gameProfileId: profile?.id ?? null,
          ign: profile?.ign ?? null,
          primaryRole: profile?.primaryRole?.name ?? null,
          tier: profile?.currentTier?.name ?? null,
          cp: profile?.competitiveCpCached ?? 0,
        };
      }),
      registrations: team.tournamentRegistrations.map((registration) => ({
        id: registration.id,
        status: registration.status,
        paymentStatus: registration.paymentStatus,
        registeredAt: registration.registeredAt,
        tournament: registration.tournament,
        roster:
          registration.tournamentRoster?.members.map((member) => ({
            ign: member.gameProfile.ign,
            role: member.gameProfile.primaryRole?.name ?? null,
            type: member.rosterType,
          })) ?? [],
      })),
      auditHistory: audits.map((audit) => ({
        id: audit.id,
        action: audit.action,
        actorDisplayName: audit.actorAccountId
          ? (actorName.get(audit.actorAccountId) ?? 'Admin')
          : 'System',
        reason: audit.reason,
        createdAt: audit.createdAt,
      })),
    };
  }

  async adminCreate(
    actorAccountId: string,
    body: {
      name?: string;
      gameId?: string;
      regionId?: string;
      description?: string;
      leaderAccountId?: string;
      logoMediaId?: string | null;
    },
  ) {
    const name = body.name?.trim() ?? '';
    const gameId = body.gameId ?? '';
    const regionId = body.regionId ?? '';
    const leaderAccountId = body.leaderAccountId ?? '';
    if (!name || !gameId || !regionId || !leaderAccountId)
      throw new BadRequestException(
        'TEAM NAME, GAME, REGION, AND LEADER ARE REQUIRED.',
      );
    const [game, region] = await Promise.all([
      this.prisma.game.findFirst({ where: { id: gameId, status: 'ACTIVE' } }),
      this.prisma.region.findFirst({ where: { id: regionId, isActive: true } }),
    ]);
    if (!game || !region)
      throw new BadRequestException('SELECT A VALID GAME AND REGION.');
    const leader = await this.prisma.account.findFirst({
      where: {
        id: leaderAccountId,
        status: 'ACTIVE',
        capabilities: { some: { capability: 'PLAYER' } },
      },
      include: { profile: true },
    });
    if (!leader)
      throw new BadRequestException('LEADER MUST BE AN ACTIVE PLAYER ACCOUNT.');
    const profile = await this.prisma.gameProfile.findFirst({
      where: { accountId: leaderAccountId, gameId, status: 'ACTIVE' },
    });
    if (!profile)
      throw new BadRequestException(
        'LEADER NEEDS AN ACTIVE GAME PROFILE FOR THIS GAME.',
      );
    const existingMembership = await this.prisma.teamMember.findFirst({
      where: {
        accountId: leaderAccountId,
        gameId,
        status: 'ACTIVE',
        team: { status: { in: [TeamStatus.PENDING, TeamStatus.APPROVED] } },
      },
    });
    if (existingMembership)
      throw new ConflictException(
        'LEADER ALREADY HAS AN ACTIVE OR PENDING TEAM FOR THIS GAME.',
      );
    const normalizedName = name.toLowerCase().replace(/\s+/g, ' ');
    const duplicate = await this.prisma.team.findFirst({
      where: { gameId, regionId, normalizedName },
    });
    if (duplicate) throw new ConflictException('TEAM NAME ALREADY EXISTS.');
    const slug = `${
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 60) || 'team'
    }-${Date.now().toString(36)}`;
    return this.prisma.$transaction(async (tx) => {
      const now = new Date();
      const team = await tx.team.create({
        data: {
          name,
          normalizedName,
          slug,
          description: body.description?.trim() ?? '',
          gameId,
          regionId,
          leaderAccountId,
          status: TeamStatus.APPROVED,
          approvedBy: actorAccountId,
          approvedAt: now,
          logoMediaId: await this.media.attachable(
            actorAccountId,
            body.logoMediaId ?? null,
          ),
        },
      });
      await tx.teamMember.create({
        data: {
          teamId: team.id,
          accountId: leaderAccountId,
          gameId,
          role: 'LEADER',
        },
      });
      await tx.auditLog.create({
        data: {
          actorAccountId,
          action: 'TEAM_ADMIN_CREATED',
          entityType: 'TEAM',
          entityId: team.id,
          afterData: { name, gameId, regionId, leaderAccountId },
        },
      });
      return team;
    });
  }

  async adminUpdate(
    actorAccountId: string,
    id: string,
    body: {
      name?: string;
      regionId?: string;
      description?: string;
      logoMediaId?: string | null;
      reason?: string;
    },
  ) {
    const existing = await this.prisma.team.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Team not found.');
    const data: {
      name?: string;
      normalizedName?: string;
      regionId?: string;
      description?: string;
      logoMediaId?: string | null;
    } = {};
    if (body.name !== undefined) {
      const name = body.name.trim();
      if (!name) throw new BadRequestException('TEAM NAME IS REQUIRED.');
      const normalizedName = name.toLowerCase().replace(/\s+/g, ' ');
      const duplicate = await this.prisma.team.findFirst({
        where: {
          gameId: existing.gameId,
          regionId: body.regionId ?? existing.regionId,
          normalizedName,
          id: { not: id },
        },
      });
      if (duplicate) throw new ConflictException('TEAM NAME ALREADY EXISTS.');
      data.name = name;
      data.normalizedName = normalizedName;
    }
    if (body.regionId !== undefined) {
      const region = await this.prisma.region.findFirst({
        where: { id: body.regionId, isActive: true },
      });
      if (!region) throw new BadRequestException('SELECT A VALID REGION.');
      data.regionId = body.regionId;
    }
    if (body.description !== undefined)
      data.description = body.description.trim();
    if (body.logoMediaId !== undefined)
      data.logoMediaId = await this.media.attachable(
        actorAccountId,
        body.logoMediaId,
      );
    const updated = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.team.update({ where: { id }, data });
      await tx.auditLog.create({
        data: {
          actorAccountId,
          action: 'TEAM_ADMIN_UPDATED',
          entityType: 'TEAM',
          entityId: id,
          beforeData: existing as never,
          afterData: updated as never,
          reason: body.reason?.trim() || null,
        },
      });
      return updated;
    });
    return updated;
  }

  async adminMemberCandidates(teamId: string, search?: string) {
    const team = await this.prisma.team.findUnique({ where: { id: teamId } });
    if (!team) throw new NotFoundException('Team not found.');
    const term = search?.trim();
    const profiles = await this.prisma.gameProfile.findMany({
      where: {
        gameId: team.gameId,
        status: 'ACTIVE',
        account: {
          status: 'ACTIVE',
          capabilities: { some: { capability: 'PLAYER' } },
        },
        ...(term
          ? {
              OR: [
                { ign: { contains: term, mode: 'insensitive' as const } },
                {
                  account: {
                    email: { contains: term, mode: 'insensitive' as const },
                  },
                },
                {
                  account: {
                    profile: {
                      displayName: {
                        contains: term,
                        mode: 'insensitive' as const,
                      },
                    },
                  },
                },
              ],
            }
          : {}),
      },
      include: {
        account: { include: { profile: { select: { displayName: true } } } },
        primaryRole: { select: { name: true } },
        currentTier: { select: { name: true } },
      },
      take: 20,
    });
    const memberships = await this.prisma.teamMember.findMany({
      where: {
        accountId: { in: profiles.map((profile) => profile.accountId) },
        gameId: team.gameId,
        status: 'ACTIVE',
        team: { status: { in: [TeamStatus.PENDING, TeamStatus.APPROVED] } },
      },
      include: { team: { select: { id: true, name: true } } },
    });
    const activeByAccount = new Map(
      memberships.map((membership) => [membership.accountId, membership]),
    );
    return profiles.map((profile) => {
      const active = activeByAccount.get(profile.accountId);
      const sameTeam = active?.teamId === teamId;
      const blocked = Boolean(active) && !sameTeam;
      return {
        gameProfileId: profile.id,
        accountId: profile.accountId,
        displayName:
          profile.account.profile?.displayName ?? profile.account.email,
        email: profile.account.email,
        ign: profile.ign,
        primaryRole: profile.primaryRole?.name ?? null,
        tier: profile.currentTier?.name ?? null,
        cp: profile.competitiveCpCached,
        currentTeam: blocked ? active!.team.name : null,
        eligible: !blocked,
        blockReason: blocked
          ? `ALREADY ACTIVE IN TEAM "${active!.team.name}" FOR THIS GAME.`
          : null,
      };
    });
  }

  async adminAddMember(
    actorAccountId: string,
    teamId: string,
    gameProfileId: string,
  ) {
    const team = await this.prisma.team.findUnique({ where: { id: teamId } });
    if (!team) throw new NotFoundException('Team not found.');
    if (
      team.status !== TeamStatus.PENDING &&
      team.status !== TeamStatus.APPROVED
    )
      throw new BadRequestException('TEAM IS NOT ACTIVE.');
    const profile = await this.prisma.gameProfile.findUnique({
      where: { id: gameProfileId },
      include: { account: { include: { capabilities: true } } },
    });
    if (!profile || profile.status !== 'ACTIVE')
      throw new BadRequestException('GAME PROFILE NOT FOUND.');
    if (profile.gameId !== team.gameId)
      throw new BadRequestException(
        'PLAYER GAME PROFILE DOES NOT MATCH TEAM GAME.',
      );
    if (
      !profile.account.capabilities.some((item) => item.capability === 'PLAYER')
    )
      throw new BadRequestException('PLAYER CAPABILITY REQUIRED.');
    const duplicate = await this.prisma.teamMember.findUnique({
      where: { teamId_accountId: { teamId, accountId: profile.accountId } },
    });
    if (duplicate && duplicate.status === 'ACTIVE')
      throw new ConflictException('PLAYER IS ALREADY A MEMBER OF THIS TEAM.');
    const conflicting = await this.prisma.teamMember.findFirst({
      where: {
        accountId: profile.accountId,
        gameId: team.gameId,
        status: 'ACTIVE',
        teamId: { not: teamId },
        team: { status: { in: [TeamStatus.PENDING, TeamStatus.APPROVED] } },
      },
      include: { team: { select: { name: true } } },
    });
    if (conflicting)
      throw new ConflictException(
        `PLAYER ALREADY ACTIVE IN TEAM "${conflicting.team.name}" FOR THIS GAME.`,
      );
    return this.prisma.$transaction(async (tx) => {
      const member = duplicate
        ? await tx.teamMember.update({
            where: { id: duplicate.id },
            data: {
              status: 'ACTIVE',
              leftAt: null,
              role: 'MEMBER',
              joinedAt: new Date(),
            },
          })
        : await tx.teamMember.create({
            data: {
              teamId,
              accountId: profile.accountId,
              gameId: team.gameId,
              role: 'MEMBER',
            },
          });
      await tx.auditLog.create({
        data: {
          actorAccountId,
          action: 'TEAM_MEMBER_ADDED',
          entityType: 'TEAM',
          entityId: teamId,
          afterData: { accountId: profile.accountId, ign: profile.ign },
        },
      });
      return member;
    });
  }

  async adminRemoveMember(
    actorAccountId: string,
    teamId: string,
    accountId: string,
  ) {
    const team = await this.prisma.team.findUnique({ where: { id: teamId } });
    if (!team) throw new NotFoundException('Team not found.');
    const member = await this.prisma.teamMember.findUnique({
      where: { teamId_accountId: { teamId, accountId } },
    });
    if (!member || member.status !== 'ACTIVE')
      throw new NotFoundException('Member not found.');
    if (member.role === 'LEADER')
      throw new BadRequestException(
        'TRANSFER LEADERSHIP BEFORE REMOVING THE TEAM LEADER.',
      );
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.teamMember.update({
        where: { id: member.id },
        data: { status: 'REMOVED', leftAt: new Date() },
      });
      await tx.auditLog.create({
        data: {
          actorAccountId,
          action: 'TEAM_MEMBER_REMOVED',
          entityType: 'TEAM',
          entityId: teamId,
          beforeData: { accountId, role: member.role },
        },
      });
      return updated;
    });
  }

  async adminTransferLeadership(
    actorAccountId: string,
    teamId: string,
    newLeaderAccountId: string,
    reason?: string,
  ) {
    if (!reason?.trim()) throw new BadRequestException('Reason is required.');
    const team = await this.prisma.team.findUnique({ where: { id: teamId } });
    if (!team) throw new NotFoundException('Team not found.');
    if (team.leaderAccountId === newLeaderAccountId)
      throw new BadRequestException('ACCOUNT IS ALREADY THE TEAM LEADER.');
    const member = await this.prisma.teamMember.findUnique({
      where: { teamId_accountId: { teamId, accountId: newLeaderAccountId } },
    });
    if (!member || member.status !== 'ACTIVE')
      throw new BadRequestException(
        'NEW LEADER MUST BE AN ACTIVE MEMBER OF THIS TEAM.',
      );
    return this.prisma.$transaction(async (tx) => {
      const oldLeader = await tx.teamMember.update({
        where: {
          teamId_accountId: { teamId, accountId: team.leaderAccountId },
        },
        data: { role: 'MEMBER' },
      });
      await tx.teamMember.update({
        where: { id: member.id },
        data: { role: 'LEADER' },
      });
      const updated = await tx.team.update({
        where: { id: teamId },
        data: { leaderAccountId: newLeaderAccountId },
      });
      await tx.auditLog.create({
        data: {
          actorAccountId,
          action: 'TEAM_LEADERSHIP_TRANSFERRED',
          entityType: 'TEAM',
          entityId: teamId,
          beforeData: { leaderAccountId: team.leaderAccountId },
          afterData: { leaderAccountId: newLeaderAccountId },
          reason: reason.trim(),
        },
      });
      return { ...updated, oldLeaderMemberId: oldLeader.id };
    });
  }
}
