import * as argon2 from 'argon2';
import { PrismaClient, Capability, CompetitionType, MembershipStatus, PrizeStatus, SeasonScope, SeasonStatus, TeamRole, TeamStatus, TierMode, TournamentStatus } from '@prisma/client';
import type { Game, Region, Season, Tier } from '@prisma/client';

const prisma = new PrismaClient();
async function main() {
  if (process.env.NODE_ENV === 'production') throw new Error('Demo seed is disabled in production.');
  const mlbb = await prisma.game.findUniqueOrThrow({ where: { slug: 'mobile-legends' } });
  const freeFire = await prisma.game.findUniqueOrThrow({ where: { slug: 'free-fire' } });
  const pubg = await prisma.game.findUniqueOrThrow({ where: { slug: 'pubg-mobile' } });
  const efootball = await prisma.game.findUniqueOrThrow({ where: { slug: 'efootball' } });
  const games: Game[] = [mlbb, freeFire, pubg, efootball];
  const region = await prisma.region.findFirstOrThrow({ where: { isActive: true } }) as Region;
  const gold = await prisma.tier.findFirstOrThrow({ where: { gameId: mlbb.id, code: 'GOLD' } }) as Tier;
  const season = await prisma.season.upsert({
    where: { id: '00000000-0000-0000-0000-000000000001' },
    update: { status: SeasonStatus.ACTIVE },
    create: { id: '00000000-0000-0000-0000-000000000001', name: 'MLBB ACEH TENGAH — SEASON 01', gameId: mlbb.id, regionId: region.id, competitionScope: SeasonScope.BOTH, status: SeasonStatus.ACTIVE, startAt: new Date('2026-08-01'), endAt: new Date('2026-12-31') },
  });
  const passwordHash = await argon2.hash('development-only-password', { type: argon2.argon2id });
  const player = await prisma.account.upsert({ where: { email: 'dev.player@pintoo.local' }, update: { passwordHash }, create: { email: 'dev.player@pintoo.local', passwordHash } });
  await prisma.accountCapability.upsert({ where: { accountId_capability: { accountId: player.id, capability: Capability.PLAYER } }, update: {}, create: { accountId: player.id, capability: Capability.PLAYER } });
  await prisma.profile.upsert({ where: { accountId: player.id }, update: { displayName: 'CE•FAAL', regionId: region.id }, create: { accountId: player.id, displayName: 'CE•FAAL', regionId: region.id } });
  const roamer = await prisma.gameRole.findFirstOrThrow({ where: { gameId: mlbb.id, name: 'Roamer' } });
  const jungler = await prisma.gameRole.findFirstOrThrow({ where: { gameId: mlbb.id, name: 'Jungler' } });
  await prisma.gameProfile.upsert({ where: { accountId_gameId: { accountId: player.id, gameId: mlbb.id } }, update: { ign: 'CE•FAAL', primaryRoleId: roamer.id, secondaryRoleId: jungler.id, competitiveCpCached: 1240, currentTierId: gold.id, gameUid: 'dev-ce-faal', gameUidPublic: false }, create: { accountId: player.id, gameId: mlbb.id, ign: 'CE•FAAL', primaryRoleId: roamer.id, secondaryRoleId: jungler.id, competitiveCpCached: 1240, currentTierId: gold.id, gameUid: 'dev-ce-faal' } });
  const team = await prisma.team.upsert({ where: { gameId_regionId_normalizedName: { gameId: mlbb.id, regionId: region.id, normalizedName: 'the syndicate order' } }, update: { leaderAccountId: player.id, status: TeamStatus.APPROVED, currentTierId: gold.id }, create: { gameId: mlbb.id, regionId: region.id, name: 'The Syndicate Order', normalizedName: 'the syndicate order', slug: 'the-syndicate-order-mlbb-aceh-tengah', leaderAccountId: player.id, status: TeamStatus.APPROVED, currentTierId: gold.id } });
  await prisma.teamMember.upsert({ where: { teamId_accountId: { teamId: team.id, accountId: player.id } }, update: { gameId: mlbb.id, role: TeamRole.LEADER, status: MembershipStatus.ACTIVE }, create: { teamId: team.id, accountId: player.id, gameId: mlbb.id, role: TeamRole.LEADER } });
  const organizerHash = await argon2.hash('development-organizer-password', { type: argon2.argon2id });
  const organizer = await prisma.account.upsert({ where: { email: 'dev.organizer@pintoo.local' }, update: { passwordHash: organizerHash }, create: { email: 'dev.organizer@pintoo.local', passwordHash: organizerHash } });
  await prisma.accountCapability.upsert({ where: { accountId_capability: { accountId: organizer.id, capability: Capability.ORGANIZER } }, update: {}, create: { accountId: organizer.id, capability: Capability.ORGANIZER } });
  for (const [name, slug, game, type, tierMode] of [['Pintoo Gold Circuit','pintoo-gold-circuit',mlbb,CompetitionType.TEAM,TierMode.RANGE],['Pintoo Open Series','pintoo-open-series',mlbb,CompetitionType.TEAM,TierMode.OPEN],['Free Fire District Cup','free-fire-district-cup',freeFire,CompetitionType.SQUAD,TierMode.OPEN],['PUBG Mobile Last Circle','pubg-mobile-last-circle',pubg,CompetitionType.SQUAD,TierMode.OPEN],['eFootball Stadium One','efootball-stadium-one',efootball,CompetitionType.SOLO,TierMode.OPEN]] as const) {
    await prisma.tournament.upsert({ where: { slug }, update: {}, create: { organizerAccountId: organizer.id, gameId: game.id, regionId: region.id, seasonId: game.id === mlbb.id ? season.id : null, name, slug, description: 'Development tournament seed.', competitionType: type, startAt: new Date('2026-10-01T10:00:00Z'), registrationOpenAt: new Date('2026-08-20T00:00:00Z'), registrationCloseAt: new Date('2026-09-30T00:00:00Z'), maxParticipants: 32, entryFee: 0, prizePool: 5000000, tierMode, status: TournamentStatus.PUBLISHED, prizeVerificationStatus: PrizeStatus.VERIFIED, isFeatured: slug === 'pintoo-open-series', minTierId: tierMode === TierMode.RANGE ? gold.id : null } });
  }
  const sponsor = await prisma.sponsor.upsert({ where: { name: 'PINTOO DEV PARTNER' }, update: {}, create: { name: 'PINTOO DEV PARTNER' } });
  await prisma.sponsorPlacement.upsert({ where: { id: '00000000-0000-0000-0000-000000000020' }, update: { isActive: true }, create: { id: '00000000-0000-0000-0000-000000000020', sponsorId: sponsor.id, placementType: 'LANDING', regionId: region.id, startAt: new Date('2026-01-01'), endAt: new Date('2027-01-01') } });
  console.log({ player: player.email, organizer: organizer.email, team: team.name, tournaments: '5 demo tournaments' });
}
main().finally(() => prisma.$disconnect());
