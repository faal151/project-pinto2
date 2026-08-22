import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, PrizeStatus, TournamentStatus } from '@prisma/client';
import { PrismaService } from './prisma.service';
import { MediaService } from './media.service';

const submissionError = (fields: Record<string, string>) =>
  new BadRequestException({
    code: 'SUBMISSION_VALIDATION_FAILED',
    message: 'Tournament is not ready for review.',
    fields,
  });

type TournamentInput = {
  name: string;
  gameId: string;
  regionId: string;
  competitionType: 'SOLO' | 'DUO' | 'SQUAD' | 'TEAM';
  description: string;
  registrationOpenAt: string;
  registrationCloseAt: string;
  startAt: string;
  maxParticipants: number;
  tierMode: 'OPEN' | 'RANGE' | 'CP_RANGE';
  minTierId?: string | null;
  maxTierId?: string | null;
  minimumCp?: number | null;
  maximumCp?: number | null;
  prizePool: string | number;
  entryFee: string | number;
  bannerMediaId?: string | null;
  posterMediaId?: string | null;
  minRoster?: number | null;
  maxRoster?: number | null;
  mainPlayerCount?: number | null;
  substituteCount?: number | null;
};
const editable: TournamentStatus[] = [
  TournamentStatus.DRAFT,
  TournamentStatus.REVISION_REQUESTED,
];
@Injectable()
export class OrganizerService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly media: MediaService,
  ) {}
  async profile(accountId: string) {
    const account = await this.prisma.account.findUniqueOrThrow({
      where: { id: accountId },
      select: {
        profile: { select: { displayName: true, avatarAssetId: true } },
      },
    });
    return {
      displayName: account.profile?.displayName ?? '',
      logoUrl: this.media.url(account.profile?.avatarAssetId ?? null),
    };
  }
  async updateProfile(
    accountId: string,
    body: { displayName?: string; logoMediaId?: string | null },
  ) {
    if (body.displayName !== undefined && !body.displayName.trim())
      throw new BadRequestException('ORGANIZER NAME IS REQUIRED.');
    const data: { displayName?: string; avatarAssetId?: string | null } = {};
    if (body.displayName !== undefined)
      data.displayName = body.displayName.trim();
    if (body.logoMediaId !== undefined)
      data.avatarAssetId = await this.media.attachable(
        accountId,
        body.logoMediaId,
      );
    await this.prisma.profile.upsert({
      where: { accountId },
      update: data,
      create: {
        accountId,
        displayName: data.displayName ?? `Organizer ${accountId.slice(0, 8)}`,
        avatarAssetId: data.avatarAssetId ?? null,
      },
    });
    return this.profile(accountId);
  }
  private normalizeRoster(input: TournamentInput): TournamentInput {
    if (input.competitionType === 'SOLO')
      return {
        ...input,
        minRoster: undefined,
        maxRoster: undefined,
        mainPlayerCount: undefined,
        substituteCount: undefined,
      };
    return input;
  }
  private async validateDraft(input: TournamentInput) {
    const open = new Date(input.registrationOpenAt);
    const close = new Date(input.registrationCloseAt);
    const start = new Date(input.startAt);
    if (
      !input.name.trim() ||
      !Number.isInteger(input.maxParticipants) ||
      input.maxParticipants < 1
    )
      throw new BadRequestException(
        'NAME, GAME, REGION, AND CAPACITY ARE REQUIRED.',
      );
    if (
      Number.isNaN(open.getTime()) ||
      Number.isNaN(close.getTime()) ||
      Number.isNaN(start.getTime()) ||
      open >= close ||
      close > start
    )
      throw new BadRequestException('INVALID REGISTRATION DATE.');
    if (
      !['SOLO', 'DUO', 'SQUAD', 'TEAM'].includes(input.competitionType) ||
      !['OPEN', 'RANGE', 'CP_RANGE'].includes(input.tierMode)
    )
      throw new BadRequestException('INVALID TOURNAMENT CONFIGURATION.');
    if (
      new Prisma.Decimal(input.prizePool).isNegative() ||
      new Prisma.Decimal(input.entryFee).isNegative()
    )
      throw new BadRequestException(
        'PRIZE POOL AND ENTRY FEE CANNOT BE NEGATIVE.',
      );
    const [game, region] = await Promise.all([
      this.prisma.game.findFirst({
        where: { id: input.gameId, status: 'ACTIVE' },
      }),
      this.prisma.region.findFirst({
        where: { id: input.regionId, isActive: true },
      }),
    ]);
    if (!game || !region)
      throw new BadRequestException('SELECT A VALID GAME AND REGION.');
  }
  private async validateSubmission(input: TournamentInput) {
    const fields: Record<string, string> = {};
    const open = new Date(input.registrationOpenAt);
    const close = new Date(input.registrationCloseAt);
    const start = new Date(input.startAt);
    if (!input.name.trim()) fields.name = 'Tournament name is required.';
    if (!Number.isInteger(input.maxParticipants) || input.maxParticipants < 1)
      fields.maxParticipants = 'Maximum participants must be greater than 0.';
    if (Number.isNaN(open.getTime()))
      fields.registrationOpenAt = 'Registration opening time is required.';
    if (Number.isNaN(close.getTime()))
      fields.registrationCloseAt = 'Registration closing time is required.';
    if (Number.isNaN(start.getTime()))
      fields.startAt = 'Tournament start time is required.';
    if (
      !Number.isNaN(open.getTime()) &&
      !Number.isNaN(close.getTime()) &&
      open >= close
    )
      fields.registrationCloseAt =
        'Registration must close after registration opens.';
    if (
      !Number.isNaN(close.getTime()) &&
      !Number.isNaN(start.getTime()) &&
      close > start
    )
      fields.registrationCloseAt =
        'Registration closing time must be before tournament start.';
    if (!input.description.trim())
      fields.description = 'Description is required for review.';
    if (!['SOLO', 'DUO', 'SQUAD', 'TEAM'].includes(input.competitionType))
      fields.competitionType = 'Competition type is invalid.';
    if (!['OPEN', 'RANGE', 'CP_RANGE'].includes(input.tierMode))
      fields.tierMode = 'Tier mode is invalid.';
    if (new Prisma.Decimal(input.prizePool).isNegative())
      fields.prizePool = 'Prize pool cannot be negative.';
    if (new Prisma.Decimal(input.entryFee).isNegative())
      fields.entryFee = 'Entry fee cannot be negative.';
    const [game, region] = await Promise.all([
      this.prisma.game.findFirst({
        where: { id: input.gameId, status: 'ACTIVE' },
      }),
      this.prisma.region.findFirst({
        where: { id: input.regionId, isActive: true },
      }),
    ]);
    if (!game) fields.gameId = 'Game is unavailable.';
    if (!region) fields.regionId = 'Region is unavailable.';
    if (input.tierMode !== 'OPEN') {
      if (!input.minTierId || !input.maxTierId)
        Object.assign(fields, {
          minTierId: 'Minimum tier is required.',
          maxTierId: 'Maximum tier is required.',
        });
      else {
        const tiers = await this.prisma.tier.findMany({
          where: {
            id: { in: [input.minTierId, input.maxTierId] },
            gameId: input.gameId,
          },
        });
        if (
          tiers.length !== 2 ||
          tiers.find((tier) => tier.id === input.minTierId)!.rankOrder >
            tiers.find((tier) => tier.id === input.maxTierId)!.rankOrder
        )
          fields.minTierId = 'Tier range is invalid.';
      }
    }
    if (
      input.minimumCp != null &&
      input.maximumCp != null &&
      input.minimumCp > input.maximumCp
    )
      fields.minimumCp = 'CP range is invalid.';
    if (input.competitionType !== 'SOLO') {
      if (
        !Number.isInteger(input.minRoster) ||
        !Number.isInteger(input.maxRoster) ||
        !Number.isInteger(input.mainPlayerCount) ||
        !Number.isInteger(input.substituteCount) ||
        input.minRoster! < 1 ||
        input.maxRoster! < input.minRoster! ||
        input.mainPlayerCount! < 1 ||
        input.mainPlayerCount! > input.maxRoster! ||
        input.substituteCount! < 0
      )
        Object.assign(fields, {
          minRoster: 'Roster is required for this competition type.',
          maxRoster: 'Roster is required for this competition type.',
        });
      if (input.competitionType === 'DUO' && input.mainPlayerCount! < 2)
        fields.mainPlayerCount = 'DUO requires at least two main players.';
    }
    if (Object.keys(fields).length) throw submissionError(fields);
  }
  private async data(accountId: string, input: TournamentInput) {
    return {
      name: input.name.trim(),
      gameId: input.gameId,
      regionId: input.regionId,
      competitionType: input.competitionType,
      description: input.description.trim(),
      registrationOpenAt: new Date(input.registrationOpenAt),
      registrationCloseAt: new Date(input.registrationCloseAt),
      startAt: new Date(input.startAt),
      maxParticipants: input.maxParticipants,
      tierMode: input.tierMode,
      minTierId: input.tierMode === 'OPEN' ? null : input.minTierId,
      maxTierId: input.tierMode === 'OPEN' ? null : input.maxTierId,
      minimumCp: input.minimumCp ?? null,
      maximumCp: input.maximumCp ?? null,
      prizePool: new Prisma.Decimal(input.prizePool),
      entryFee: new Prisma.Decimal(input.entryFee),
      bannerMediaId: await this.media.attachable(
        accountId,
        input.bannerMediaId,
      ),
      posterMediaId: await this.media.attachable(
        accountId,
        input.posterMediaId,
      ),
      minRoster: input.competitionType === 'SOLO' ? null : input.minRoster,
      maxRoster: input.competitionType === 'SOLO' ? null : input.maxRoster,
      mainPlayerCount:
        input.competitionType === 'SOLO' ? null : input.mainPlayerCount,
      substituteCount:
        input.competitionType === 'SOLO' ? null : input.substituteCount,
    };
  }
  async list(accountId: string) {
    return this.prisma.tournament.findMany({
      where: { organizerAccountId: accountId },
      orderBy: { createdAt: 'desc' },
      include: {
        game: { select: { name: true } },
        region: { select: { name: true } },
      },
    });
  }
  async detail(accountId: string, id: string) {
    const item = await this.prisma.tournament.findFirst({
      where: { id, organizerAccountId: accountId },
      include: { game: true, region: true, minTier: true, maxTier: true },
    });
    if (!item) throw new NotFoundException('Tournament not found.');
    return {
      ...item,
      bannerUrl: item.bannerMediaId ? `/media/${item.bannerMediaId}` : null,
      posterUrl: item.posterMediaId ? `/media/${item.posterMediaId}` : null,
    };
  }
  async create(accountId: string, input: TournamentInput) {
    input = this.normalizeRoster(input);
    await this.validateDraft(input);
    const slug = `${
      input.name
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 60) || 'tournament'
    }-${Date.now().toString(36)}`;
    return this.prisma.tournament.create({
      data: {
        ...(await this.data(accountId, input)),
        slug,
        organizerAccountId: accountId,
        createdByAccountId: accountId,
        source: 'ORGANIZER',
        prizeVerificationStatus: new Prisma.Decimal(
          input.prizePool,
        ).greaterThan(0)
          ? PrizeStatus.PENDING
          : PrizeStatus.NOT_REQUIRED,
      },
    });
  }
  async update(accountId: string, id: string, input: TournamentInput) {
    const tournament = await this.detail(accountId, id);
    if (!editable.includes(tournament.status))
      throw new ForbiddenException(
        'Tournament cannot be edited in its current state.',
      );
    input = this.normalizeRoster(input);
    await this.validateDraft(input);
    return this.prisma.tournament.update({
      where: { id },
      data: {
        ...(await this.data(accountId, input)),
        status: TournamentStatus.DRAFT,
        organizerFeedback: null,
        prizeVerificationStatus: new Prisma.Decimal(
          input.prizePool,
        ).greaterThan(0)
          ? PrizeStatus.PENDING
          : PrizeStatus.NOT_REQUIRED,
      },
    });
  }
  async submit(accountId: string, id: string) {
    const tournament = await this.detail(accountId, id);
    if (!editable.includes(tournament.status))
      throw new ForbiddenException(
        'Tournament cannot be submitted in its current state.',
      );
    await this.validateSubmission({
      name: tournament.name,
      gameId: tournament.gameId,
      regionId: tournament.regionId,
      competitionType: tournament.competitionType,
      description: tournament.description,
      registrationOpenAt: tournament.registrationOpenAt.toISOString(),
      registrationCloseAt: tournament.registrationCloseAt.toISOString(),
      startAt: tournament.startAt.toISOString(),
      maxParticipants: tournament.maxParticipants,
      tierMode: tournament.tierMode,
      minTierId: tournament.minTierId,
      maxTierId: tournament.maxTierId,
      minimumCp: tournament.minimumCp,
      maximumCp: tournament.maximumCp,
      prizePool: tournament.prizePool.toString(),
      entryFee: tournament.entryFee.toString(),
      minRoster: tournament.minRoster,
      maxRoster: tournament.maxRoster,
      mainPlayerCount: tournament.mainPlayerCount,
      substituteCount: tournament.substituteCount,
    });
    const updated = await this.prisma.tournament.update({
      where: { id },
      data: { status: TournamentStatus.SUBMITTED, organizerFeedback: null },
    });
    await this.audit(accountId, 'TOURNAMENT_SUBMITTED', id);
    return updated;
  }
  async audit(
    actorAccountId: string,
    action: string,
    entityId: string,
    reason?: string,
  ) {
    await this.prisma.auditLog.create({
      data: {
        actorAccountId,
        action,
        entityType: 'TOURNAMENT',
        entityId,
        reason,
      },
    });
  }
}
