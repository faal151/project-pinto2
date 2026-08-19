import { PrismaClient, CompetitionType, MembershipStatus, TeamRole, TournamentStatus, PrizeStatus, TierMode } from '@prisma/client';
import { DomainInvariantsService } from '../src/domain-invariants.service';
import { PrismaService } from '../src/prisma.service';

const prisma = new PrismaClient();
async function rejects(name: string, run: () => Promise<unknown>) { try { await run(); throw new Error(`${name} was accepted`); } catch (error) { if (error instanceof Error && error.message.endsWith('was accepted')) throw error; } }
async function main() {
  const player = await prisma.account.findUniqueOrThrow({ where: { email: 'dev.player@pintoo.local' } });
  const servicePrisma = new PrismaService(); await servicePrisma.$connect(); const invariants = new DomainInvariantsService(servicePrisma);
  const mlbb = await prisma.game.findUniqueOrThrow({ where: { slug: 'mobile-legends' } });
  const freeFire = await prisma.game.findUniqueOrThrow({ where: { slug: 'free-fire' } });
  const region = await prisma.region.findUniqueOrThrow({ where: { slug: 'aceh-tengah' } });
  const gold = await prisma.tier.findFirstOrThrow({ where: { gameId: mlbb.id, code: 'GOLD' } });
  const mlbbRole = await prisma.gameRole.findFirstOrThrow({ where: { gameId: mlbb.id } });
  const playerGameProfile = await prisma.gameProfile.findUniqueOrThrow({ where: { accountId_gameId: { accountId: player.id, gameId: mlbb.id } } });
  const organizer = await prisma.account.findUniqueOrThrow({ where: { email: 'dev.organizer@pintoo.local' } });
  await prisma.teamMember.deleteMany({ where: { team: { name: { startsWith: 'Integrity ' } } } });
  await prisma.team.deleteMany({ where: { name: { startsWith: 'Integrity ' } } });
  await prisma.tournamentRegistration.deleteMany({ where: { tournament: { name: { startsWith: 'Integrity ' } } } });
  await prisma.tournament.deleteMany({ where: { name: { startsWith: 'Integrity ' } } });
  await rejects('duplicate email', () => prisma.account.create({ data: { email: player.email, passwordHash: 'x' } }));
  await rejects('duplicate game profile', () => prisma.gameProfile.create({ data: { accountId: player.id, gameId: mlbb.id, ign: 'duplicate' } }));
  await rejects('same roles', () => prisma.gameProfile.update({ where: { accountId_gameId: { accountId: player.id, gameId: mlbb.id } }, data: { primaryRoleId: mlbbRole.id, secondaryRoleId: mlbbRole.id } }));
  await rejects('role from another game', () => invariants.validateGameProfileRoles(freeFire.id, mlbbRole.id));
  await rejects('roles for unsupported game', () => invariants.validateGameProfileRoles(freeFire.id, mlbbRole.id));
  await rejects('negative CP', () => prisma.gameProfile.update({ where: { accountId_gameId: { accountId: player.id, gameId: mlbb.id } }, data: { competitiveCpCached: -1 } }));
  await rejects('negative prize', () => prisma.tournament.create({ data: { organizerAccountId: organizer.id, gameId: mlbb.id, regionId: region.id, name: 'bad prize', slug: `bad-prize-${Date.now()}`, description: 'x', competitionType: CompetitionType.TEAM, startAt: new Date('2026-12-02'), registrationOpenAt: new Date('2026-10-01'), registrationCloseAt: new Date('2026-12-01'), maxParticipants: 1, entryFee: 0, prizePool: -1, tierMode: TierMode.OPEN } }));
  await rejects('invalid season dates', () => prisma.season.create({ data: { name: 'bad dates', gameId: mlbb.id, regionId: region.id, competitionScope: 'PLAYER', startAt: new Date('2026-12-02'), endAt: new Date('2026-12-01') } }));
  const teamTwo = await prisma.team.create({ data: { gameId: mlbb.id, regionId: region.id, name: `Integrity Two ${Date.now()}`, normalizedName: `integrity-two-${Date.now()}`, slug: `integrity-two-${Date.now()}`, leaderAccountId: player.id, status: 'APPROVED', currentTierId: gold.id } });
  await rejects('second active team same game', () => prisma.teamMember.create({ data: { teamId: teamTwo.id, accountId: player.id, gameId: mlbb.id, role: TeamRole.LEADER, status: MembershipStatus.ACTIVE } }));
  await rejects('team member game mismatch', () => invariants.validateTeamMemberGame(teamTwo.id, freeFire.id));
  const freeTeam = await prisma.team.create({ data: { gameId: freeFire.id, regionId: region.id, name: `Integrity FF ${Date.now()}`, normalizedName: `integrity-ff-${Date.now()}`, slug: `integrity-ff-${Date.now()}`, leaderAccountId: player.id, status: 'APPROVED' } });
  await prisma.teamMember.create({ data: { teamId: freeTeam.id, accountId: player.id, gameId: freeFire.id, role: TeamRole.LEADER, status: MembershipStatus.ACTIVE } });
  const seedTeam = await prisma.team.findUniqueOrThrow({ where: { gameId_regionId_normalizedName: { gameId: mlbb.id, regionId: region.id, normalizedName: 'the syndicate order' } } });
  const valid = await prisma.tournament.create({ data: { organizerAccountId: organizer.id, gameId: mlbb.id, regionId: region.id, name: `Integrity Valid ${Date.now()}`, slug: `integrity-valid-${Date.now()}`, description: 'valid', competitionType: CompetitionType.TEAM, startAt: new Date('2026-12-02'), registrationOpenAt: new Date('2026-10-01'), registrationCloseAt: new Date('2026-12-01'), maxParticipants: 8, entryFee: 0, prizePool: 1000000, tierMode: TierMode.OPEN, status: TournamentStatus.DRAFT, prizeVerificationStatus: PrizeStatus.VERIFIED } });
  await rejects('registration without participant', () => prisma.tournamentRegistration.create({ data: { tournamentId: valid.id, registeredBy: player.id } }));
  await rejects('team registration with player participant', () => invariants.validateRegistrationParticipant(valid.id, player.id, playerGameProfile.id));
  await invariants.validateRegistrationParticipant(valid.id, null, null, seedTeam.id);
  await prisma.tournamentRegistration.create({ data: { tournamentId: valid.id, teamId: seedTeam.id, registeredBy: player.id, status: 'CONFIRMED' } });
  const solo = await prisma.tournament.create({ data: { organizerAccountId: organizer.id, gameId: mlbb.id, regionId: region.id, name: `Integrity Solo ${Date.now()}`, slug: `integrity-solo-${Date.now()}`, description: 'valid', competitionType: CompetitionType.SOLO, startAt: new Date('2026-12-02'), registrationOpenAt: new Date('2026-10-01'), registrationCloseAt: new Date('2026-12-01'), maxParticipants: 8, entryFee: 0, prizePool: 1000000, tierMode: TierMode.OPEN } });
  await rejects('solo registration with team', () => invariants.validateRegistrationParticipant(solo.id, null, null, teamTwo.id));
  await servicePrisma.$disconnect();
  console.log('Database integrity tests passed');
}
main().finally(() => prisma.$disconnect());
