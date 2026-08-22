import { createHash, randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { Capability, CompetitionType, MembershipStatus, PaymentStatus, RegistrationStatus, TeamRole, TeamStatus, TournamentStatus } from '@prisma/client';
import { apiEnv, cleanupFixtures, prisma } from './test-db';

const hash = (v: string) => createHash('sha256').update(v).digest('hex');
function assert(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }
async function session(accountId: string) { const token = randomBytes(32).toString('base64url'); await prisma.session.create({ data: { accountId, tokenHash: hash(token), expiresAt: new Date(Date.now() + 60000) } }); return token; }
async function start() { const child = spawn('node', ['dist/src/main.js'], { env: { ...apiEnv, NODE_ENV: 'production', PORT: '3112' }, stdio: 'ignore' }); for (let i = 0; i < 20; i += 1) { try { await fetch('http://localhost:3112/v1/health'); return child; } catch { await new Promise((r) => setTimeout(r, 200)); } } throw new Error('API did not start'); }

async function main() {
  const child = await start(); const suffix = Date.now(); const base = 'http://localhost:3112/v1';
  const fixture = { accountIds: [] as string[], teamIds: [] as string[], tournamentIds: [] as string[] };
  try {
    const game = await prisma.game.findFirstOrThrow({ where: { supportsRoles: true } });
    const region = await prisma.region.findFirstOrThrow({ where: { isActive: true } });
    const role = await prisma.gameRole.findFirstOrThrow({ where: { gameId: game.id } });
    const adminPermission = await prisma.permission.upsert({ where: { code: 'platform.manage' }, update: {}, create: { code: 'platform.manage' } });
    const superRole = await prisma.role.upsert({ where: { name: 'SUPER_ADMIN' }, update: {}, create: { name: 'SUPER_ADMIN' } });
    await prisma.rolePermission.upsert({ where: { roleId_permissionId: { roleId: superRole.id, permissionId: adminPermission.id } }, update: {}, create: { role: { connect: { id: superRole.id } }, permission: { connect: { id: adminPermission.id } } } });

    const headers = (token?: string) => ({ Cookie: `pintoo_session=${token ?? 'none'}; pintoo_csrf=x`, 'x-csrf-token': 'x', 'content-type': 'application/json' });
    const get = (token: string | undefined, path: string) => fetch(`${base}${path}`, { headers: headers(token) });
    const send = (token: string | undefined, method: string, path: string, body?: unknown) => fetch(`${base}${path}`, { method, headers: headers(token), body: body ? JSON.stringify(body) : undefined });

    // -- RBAC baseline
    const adminAccount = await prisma.account.create({ data: { email: `admin.${suffix}@test.local`, passwordHash: 'x', adminRoleAssignments: { create: { roleId: superRole.id, scopeType: 'GLOBAL' } } } });
    fixture.accountIds.push(adminAccount.id);
    const plainPlayer = await prisma.account.create({ data: { email: `plain.${suffix}@test.local`, passwordHash: 'x', capabilities: { create: { capability: Capability.PLAYER } }, profile: { create: { displayName: 'plain' } } } });
    fixture.accountIds.push(plainPlayer.id);
    const [adminToken, playerToken] = await Promise.all([session(adminAccount.id), session(plainPlayer.id)]);
    assert((await get(undefined, '/admin/users')).status === 401, 'anonymous users blocked');
    assert((await get(playerToken, '/admin/users')).status === 403, 'player users forbidden');
    assert((await get(playerToken, '/admin/teams')).status === 403, 'player teams forbidden');
    assert((await get(adminToken, '/admin/users')).ok, 'admin users list');

    // -- Admin creates PLAYER user with Argon2id password
    const createdUser = await send(adminToken, 'POST', '/admin/users', { email: `p1.${suffix}@test.local`, password: 'Sup3rSecret!pass', capabilities: ['PLAYER'], displayName: 'Player One' });
    assert(createdUser.ok, `create user ${createdUser.status}`);
    const userBody = (await createdUser.json()).data;
    assert(!JSON.stringify(userBody).includes('passwordHash'), 'no password hash exposure');
    const p1 = await prisma.account.findUniqueOrThrow({ where: { email: `p1.${suffix}@test.local` } });
    fixture.accountIds.push(p1.id);
    const login = await fetch(`${base}/auth/login`, { method: 'POST', headers: headers(), body: JSON.stringify({ email: `p1.${suffix}@test.local`, password: 'Sup3rSecret!pass' }) });
    assert(login.ok, 'argon2id login works');
    assert((await send(adminToken, 'POST', '/admin/users', { email: `bad.${suffix}@test.local`, password: 'short', capabilities: ['PLAYER'] })).status === 401, 'weak password rejected');

    // -- Admin game profile with real role names, UNRANKED / 0 CP defaults
    const profileResponse = await send(adminToken, 'POST', `/admin/users/${p1.id}/game-profiles`, { gameId: game.id, ign: `ign1${suffix}`, primaryRoleId: role.id });
    assert(profileResponse.ok, 'game profile created');
    const profileBody = (await profileResponse.json()).data;
    assert(profileBody.tier === 'UNRANKED' && profileBody.cp === 0, 'unranked zero cp defaults');
    const userDetail = (await (await get(adminToken, `/admin/users/${p1.id}`)).json()).data;
    assert(userDetail.gameProfiles[0].primaryRole === role.name, 'role name exposed, not uuid');

    // -- Admin creates team (APPROVED by default)
    const teamResponse = await send(adminToken, 'POST', '/admin/teams', { name: `Admin Team ${suffix}`, gameId: game.id, regionId: region.id, leaderAccountId: p1.id, description: 'built by admin' });
    assert(teamResponse.ok, `admin create team ${teamResponse.status}`);
    const teamBody = (await teamResponse.json()).data;
    assert(teamBody.status === TeamStatus.APPROVED, 'admin team approved');
    fixture.teamIds.push(teamBody.id);
    const auditCreated = await prisma.auditLog.findFirst({ where: { entityType: 'TEAM', entityId: teamBody.id, action: 'TEAM_ADMIN_CREATED' } });
    assert(auditCreated, 'TEAM_ADMIN_CREATED audited');
    const leaderCap = await prisma.accountCapability.findUniqueOrThrow({ where: { accountId_capability: { accountId: p1.id, capability: Capability.PLAYER } } });
    assert(Boolean(leaderCap), 'leader is player');
    assert((await send(adminToken, 'POST', '/admin/teams', { name: `X${suffix}`, gameId: game.id, regionId: region.id, leaderAccountId: adminAccount.id })).status === 400, 'non-player leader rejected');

    // -- Candidates + roster management
    const makePlayer = async (email: string, ign: string) => { const account = await prisma.account.create({ data: { email: `${email}.${suffix}@test.local`, passwordHash: 'x', capabilities: { create: { capability: Capability.PLAYER } }, profile: { create: { displayName: email } }, gameProfiles: { create: { gameId: game.id, ign } } } }); fixture.accountIds.push(account.id); return account; };
    const p2 = await makePlayer('p2', `ign2${suffix}`);
    const candidates = (await (await get(adminToken, `/admin/teams/${teamBody.id}/candidate-members?search=ign2`)).json()).data as Array<{ accountId: string; eligible: boolean; gameProfileId: string }>;
    const candidate = candidates.find((item) => item.accountId === p2.id);
    assert(candidate && candidate.eligible, 'candidate eligible');
    const p2Profile = await prisma.gameProfile.findFirstOrThrow({ where: { accountId: p2.id } });
    assert((await send(adminToken, 'POST', `/admin/teams/${teamBody.id}/members`, {})).status === 400, 'member payload required');
    assert((await send(adminToken, 'POST', `/admin/teams/${teamBody.id}/members`, { gameProfileId: p2Profile.id })).ok, 'add member');
    assert((await send(adminToken, 'POST', `/admin/teams/${teamBody.id}/members`, { gameProfileId: p2Profile.id })).status === 409, 'duplicate member blocked');
    const memberAudit = await prisma.auditLog.findFirst({ where: { entityType: 'TEAM', entityId: teamBody.id, action: 'TEAM_MEMBER_ADDED' } });
    assert(memberAudit, 'TEAM_MEMBER_ADDED audited');

    // one active team per player/game enforcement
    const p5 = await makePlayer('p5', `ign5${suffix}`);
    const otherTeam = await prisma.team.create({ data: { gameId: game.id, regionId: region.id, name: `Rival ${suffix}`, normalizedName: `rival ${suffix}`, slug: `rival-${suffix}`, leaderAccountId: p5.id, status: TeamStatus.APPROVED, members: { create: [{ accountId: p5.id, gameId: game.id, role: TeamRole.LEADER }] } } });
    fixture.teamIds.push(otherTeam.id);
    const p3 = await makePlayer('p3', `ign3${suffix}`);
    const rivalTeam = await prisma.team.create({ data: { gameId: game.id, regionId: region.id, name: `Holder ${suffix}`, normalizedName: `holder ${suffix}`, slug: `holder-${suffix}`, leaderAccountId: p3.id, status: TeamStatus.APPROVED, members: { create: [{ accountId: p3.id, gameId: game.id, role: TeamRole.LEADER }] } } });
    fixture.teamIds.push(rivalTeam.id);
    const p3Profile = await prisma.gameProfile.findFirstOrThrow({ where: { accountId: p3.id } });
    const blockedAdd = await send(adminToken, 'POST', `/admin/teams/${teamBody.id}/members`, { gameProfileId: p3Profile.id });
    assert(blockedAdd.status === 409, 'same-game active team blocks add');
    assert(JSON.stringify(await blockedAdd.json()).includes(`Holder ${suffix}`), 'block reason names current team');

    // transfer leadership
    assert((await send(adminToken, 'POST', `/admin/teams/${teamBody.id}/transfer-leadership`, { newLeaderAccountId: p2.id })).status === 400, 'reason required');
    assert((await send(adminToken, 'POST', `/admin/teams/${teamBody.id}/transfer-leadership`, { newLeaderAccountId: p2.id, reason: 'inactive leader' })).ok, 'leadership transferred');
    const [oldLeaderMember, newLeaderMember] = await Promise.all([prisma.teamMember.findUniqueOrThrow({ where: { teamId_accountId: { teamId: teamBody.id, accountId: p1.id } } }), prisma.teamMember.findUniqueOrThrow({ where: { teamId_accountId: { teamId: teamBody.id, accountId: p2.id } } })]);
    assert(oldLeaderMember.role === TeamRole.MEMBER && newLeaderMember.role === TeamRole.LEADER, 'roles swapped');
    assert((await prisma.team.findUniqueOrThrow({ where: { id: teamBody.id } })).leaderAccountId === p2.id, 'team leader updated');
    assert((await prisma.auditLog.findFirst({ where: { entityType: 'TEAM', entityId: teamBody.id, action: 'TEAM_LEADERSHIP_TRANSFERRED', reason: 'inactive leader' } })) !== null, 'transfer audited');
    const removeLeaderAttempt = await send(adminToken, 'POST', `/admin/teams/${teamBody.id}/members/${p2.id}/remove`);
    assert(removeLeaderAttempt.status === 400, 'cannot remove leader without transfer');
    assert((await send(adminToken, 'POST', `/admin/teams/${teamBody.id}/members/${p1.id}/remove`)).ok, 'remove member');
    assert((await prisma.auditLog.count({ where: { entityType: 'TEAM', entityId: teamBody.id, action: 'TEAM_MEMBER_REMOVED' } })) === 1, 'removal audited');
    // re-add path reactivates a previously removed membership row
    assert((await send(adminToken, 'POST', `/admin/teams/${teamBody.id}/members`, { gameProfileId: (await prisma.gameProfile.findFirstOrThrow({ where: { accountId: p1.id } })).id })).ok, 'reactivated former member');

    // -- Tournaments
    const mkTournament = async (name: string, competitionType: CompetitionType, entryFee: number, maxParticipants: number, status: TournamentStatus) => { const tournament = await prisma.tournament.create({ data: { organizerAccountId: adminAccount.id, gameId: game.id, regionId: region.id, name: `${name} ${suffix}`, slug: `${name}-${suffix}`.toLowerCase(), description: 't', competitionType, startAt: new Date(Date.now() + 86400000 * 3), registrationOpenAt: new Date(Date.now() - 86400000), registrationCloseAt: new Date(Date.now() + 86400000), maxParticipants, entryFee, prizePool: 0, tierMode: 'OPEN', status, minRoster: competitionType === 'SOLO' ? null : 2, maxRoster: competitionType === 'SOLO' ? null : 2, mainPlayerCount: competitionType === 'SOLO' ? null : 2, substituteCount: competitionType === 'SOLO' ? null : 0 } }); fixture.tournamentIds.push(tournament.id); return tournament; };
    const tFree = await mkTournament('Free Cup', CompetitionType.SQUAD, 0, 5, TournamentStatus.PUBLISHED);
    const tPaid = await mkTournament('Paid Cup', CompetitionType.SQUAD, 50000, 5, TournamentStatus.PUBLISHED);
    const tSolo = await mkTournament('Solo Cup', CompetitionType.SOLO, 0, 5, TournamentStatus.PUBLISHED);

    const eligible = (await (await get(adminToken, `/admin/teams/${teamBody.id}/eligible-tournaments`)).json()).data as Array<{ id: string }>;
    assert(eligible.some((item) => item.id === tFree.id) && eligible.some((item) => item.id === tPaid.id), 'eligible lists squad tournaments');
    assert(!eligible.some((item) => item.id === tSolo.id), 'solo excluded from team targets');

    const eligibility = (await (await get(adminToken, `/admin/teams/${teamBody.id}/team-eligibility?tournamentId=${tFree.id}`)).json()).data;
    assert(eligibility.eligible === true, 'eligibility dry run passes');
    assert(eligibility.rosterConfig.mainPlayerCount === 2, 'persisted config exposed');

    const register = (tournamentId: string, body: unknown) => send(adminToken, 'POST', `/admin/tournaments/${tournamentId}/register-team`, body);
    const mainProfiles = await prisma.gameProfile.findMany({ where: { accountId: { in: [p1.id, p2.id] }, gameId: game.id } });
    assert((await register(tFree.id, { teamId: teamBody.id, mainGameProfileIds: [mainProfiles[0].id] })).status === 400, 'roster size enforced');
    assert((await register(tFree.id, { teamId: teamBody.id, mainGameProfileIds: [mainProfiles[0].id, mainProfiles[0].id] })).status === 400, 'duplicate roster member rejected');
    assert((await register(tFree.id, { teamId: teamBody.id, mainGameProfileIds: [mainProfiles[0].id, p3Profile.id] })).status === 400, 'non-member rejected');
    assert((await register(tSolo.id, { teamId: teamBody.id, mainGameProfileIds: mainProfiles.map((item) => item.id) })).status === 400, 'solo tournament rejected');

    const freeRegistration = await register(tFree.id, { teamId: teamBody.id, mainGameProfileIds: mainProfiles.map((item) => item.id), substituteGameProfileIds: [] });
    assert(freeRegistration.ok, 'free registration created');
    const freeBody = (await freeRegistration.json()).data;
    assert(freeBody.status === RegistrationStatus.CONFIRMED && freeBody.paymentStatus === PaymentStatus.NOT_REQUIRED, 'free confirmed');
    assert((await register(tFree.id, { teamId: teamBody.id, mainGameProfileIds: mainProfiles.map((item) => item.id) })).status === 409, 'duplicate team registration blocked');
    const paidRegistration = await register(tPaid.id, { teamId: teamBody.id, mainGameProfileIds: mainProfiles.map((item) => item.id) });
    const paidBody = (await paidRegistration.json()).data;
    assert(paidBody.status === RegistrationStatus.PENDING_PAYMENT && paidBody.paymentStatus === PaymentStatus.PENDING, 'paid stays pending payment');
    assert((await prisma.auditLog.findFirst({ where: { entityType: 'TEAM', entityId: teamBody.id, action: 'TEAM_ADMIN_REGISTERED_TO_TOURNAMENT' } })) !== null, 'registration audited');
    const snapshot = await prisma.tournamentRoster.findFirstOrThrow({ where: { registration: { tournamentId: tFree.id, teamId: teamBody.id } }, include: { members: true } });
    assert(snapshot.members.length === 2 && snapshot.members.every((member) => member.rosterType === 'MAIN'), 'immutable snapshot stored');

    // capacity full rejection
    const tFull = await mkTournament('Full Cup', CompetitionType.SQUAD, 0, 1, TournamentStatus.PUBLISHED);
    const p4 = await makePlayer('p4', `ign4${suffix}`);
    const p4Profile = await prisma.gameProfile.findFirstOrThrow({ where: { accountId: p4.id } });
    const holderAdd = await send(adminToken, 'POST', `/admin/teams/${rivalTeam.id}/members`, { gameProfileId: p4Profile.id });
    assert(holderAdd.ok, 'rival second member added');
    await prisma.tournamentRegistration.create({ data: { tournamentId: tFull.id, teamId: otherTeam.id, registeredBy: adminAccount.id, status: 'CONFIRMED', paymentStatus: 'NOT_REQUIRED' } });
    const fullAttempt = await register(tFull.id, { teamId: rivalTeam.id, mainGameProfileIds: [p3Profile.id, p4Profile.id] });
    assert(fullAttempt.status === 409, 'capacity enforced');

    // -- Registrations listing
    const registrations = (await (await get(adminToken, '/admin/registrations')).json()).data;
    assert(registrations.some((item: { id: string; participantType: string }) => item.id === freeBody.id && item.participantType === 'TEAM'), 'registrations list includes team entry');
    const filtered = (await (await get(adminToken, '/admin/registrations?filter=PENDING_PAYMENT&search=Paid')).json()).data;
    assert(filtered.length >= 1 && filtered.every((item: { status: string }) => item.status === 'PENDING_PAYMENT'), 'filter and search work');

    // -- Player visibility via roster snapshot
    const p2Token = await session(p2.id);
    const mineRaw = (await (await get(p2Token, '/player/registrations')).json()).data;
    assert(JSON.stringify(mineRaw).includes(`Free Cup ${suffix}`), 'registered roster member sees team tournament');

    console.log('Admin user/team/registration integration tests passed');
  } finally { child.kill(); await cleanupFixtures(prisma, fixture); await prisma.$disconnect(); }
}
void main();
