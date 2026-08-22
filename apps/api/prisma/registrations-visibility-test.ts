import { createHash, randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { Capability, CompetitionType, MembershipStatus, TeamRole, TeamStatus, TournamentStatus } from '@prisma/client';
import { apiEnv, cleanupFixtures, prisma } from './test-db';
const hash = (v: string) => createHash('sha256').update(v).digest('hex'); function assert(v: unknown, m: string): asserts v { if (!v) throw new Error(m); }
async function session(accountId: string) { const token = randomBytes(32).toString('base64url'); await prisma.session.create({ data: { accountId, tokenHash: hash(token), expiresAt: new Date(Date.now() + 60000) } }); return token; }
async function start() { const child = spawn('node', ['dist/src/main.js'], { env: { ...apiEnv, NODE_ENV: 'production', PORT: '3114' }, stdio: 'ignore' }); for (let i = 0; i < 20; i += 1) { try { await fetch('http://localhost:3114/v1/health'); return child; } catch { await new Promise((r) => setTimeout(r, 200)); } } throw new Error('API did not start'); }
async function main() {
  const child = await start(); const suffix = Date.now(); const base = 'http://localhost:3114/v1';
  const fixture = { accountIds: [] as string[], teamIds: [] as string[], tournamentIds: [] as string[] };
  try {
    const game = await prisma.game.findFirstOrThrow();
    const region = await prisma.region.findFirstOrThrow({ where: { isActive: true } });
    const make = async (email: string, role: TeamRole) => prisma.account.create({ data: { email: `${email}.${suffix}@test`, passwordHash: 'x', capabilities: { create: { capability: Capability.PLAYER } }, profile: { create: { displayName: email } }, gameProfiles: { create: { gameId: game.id, ign: email } } } });
    const leader = await make('leader', TeamRole.LEADER);
    const rosterMember = await make('roster', TeamRole.MEMBER);
    const benchMember = await make('bench', TeamRole.MEMBER);
    fixture.accountIds.push(leader.id, rosterMember.id, benchMember.id);
    const profiles = await prisma.gameProfile.findMany({ where: { accountId: { in: [leader.id, rosterMember.id] } } });
    const team = await prisma.team.create({ data: { gameId: game.id, regionId: region.id, name: `Vis ${suffix}`, normalizedName: `vis ${suffix}`, slug: `vis-${suffix}`, leaderAccountId: leader.id, status: TeamStatus.APPROVED, members: { create: [leader.id, rosterMember.id, benchMember.id].map((accountId) => ({ accountId, gameId: game.id, role: accountId === leader.id ? TeamRole.LEADER : TeamRole.MEMBER, status: MembershipStatus.ACTIVE })) } } });
    fixture.teamIds.push(team.id);
    const tournament = await prisma.tournament.create({ data: { organizerAccountId: leader.id, gameId: game.id, regionId: region.id, name: `Vis Cup ${suffix}`, slug: `vis-cup-${suffix}`, description: 't', competitionType: CompetitionType.SQUAD, startAt: new Date(Date.now() + 86400000 * 3), registrationOpenAt: new Date(Date.now() - 86400000), registrationCloseAt: new Date(Date.now() + 86400000), maxParticipants: 8, entryFee: 0, prizePool: 0, tierMode: 'OPEN', status: TournamentStatus.PUBLISHED, minRoster: 2, maxRoster: 2, mainPlayerCount: 2, substituteCount: 0 } });
    fixture.tournamentIds.push(tournament.id);
    const registration = await prisma.tournamentRegistration.create({ data: { tournamentId: tournament.id, teamId: team.id, registeredBy: leader.id, status: 'CONFIRMED', paymentStatus: 'NOT_REQUIRED', tournamentRoster: { create: { members: { create: profiles.map((p) => ({ gameProfileId: p.id, rosterType: 'MAIN' as const })) } } } } });

    const get = async (token: string) => (await (await fetch(`${base}/player/registrations`, { headers: { Cookie: `pintoo_session=${token}` } })).json() as { data: { id: string }[] }).data;
    const [leaderToken, rosterToken, benchToken] = await Promise.all([session(leader.id), session(rosterMember.id), session(benchMember.id)]);

    const leaderList = await get(leaderToken);
    assert(leaderList.some((r) => r.id === registration.id), 'LEADER cannot see team registration');
    console.log('LEADER VISIBILITY: PASS');

    const rosterList = await get(rosterToken);
    assert(rosterList.some((r) => r.id === registration.id), 'ROSTER MEMBER cannot see team registration');
    console.log('ROSTER MEMBER VISIBILITY: PASS');

    const benchList = await get(benchToken);
    console.log(`NON-ROSTER MEMBER SEES REGISTRATION: ${benchList.some((r) => r.id === registration.id) ? 'YES (all-active-members rule)' : 'NO (roster-only rule)'}`);

    // SOLO regression
    const soloReg = await prisma.tournamentRegistration.create({ data: { tournamentId: tournament.id, accountId: benchMember.id, gameProfileId: profiles[0].id, registeredBy: benchMember.id, status: 'CONFIRMED' } });
    const soloList = await get(benchToken);
    assert(soloList.some((r) => r.id === soloReg.id), 'SOLO regression failed');
    console.log('SOLO REGRESSION: PASS');
    console.log('VISIBILITY TEST: ALL PASS');
  } finally { await child.kill(); await cleanupFixtures(prisma, fixture); await prisma.$disconnect(); }
}
void main();
