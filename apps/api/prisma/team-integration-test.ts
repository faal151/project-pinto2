import { createHash, randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { Capability, ScopeType } from '@prisma/client';
import { apiEnv, cleanupFixtures, prisma } from './test-db';
const hash = (token: string) => createHash('sha256').update(token).digest('hex'); function assert(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }
async function start() { const child = spawn('node', ['dist/src/main.js'], { env: { ...apiEnv, NODE_ENV: 'production', PORT: '3113' }, stdio: 'ignore' }); for (let i = 0; i < 20; i += 1) { try { await fetch('http://localhost:3113/v1/health'); return child; } catch { await new Promise((resolve) => setTimeout(resolve, 200)); } } throw new Error('API did not start'); }
async function session(accountId: string) { const token = randomBytes(32).toString('base64url'); await prisma.session.create({ data: { accountId, tokenHash: hash(token), expiresAt: new Date(Date.now() + 60000) } }); return token; }
async function main() { const child = await start(); const suffix = Date.now(); const base = 'http://localhost:3113/v1'; const fixture = { accountIds: [] as string[], teamIds: [] as string[] }; try {
  const games = await prisma.game.findMany({ where: { status: 'ACTIVE' }, take: 2 });
  const [gameA, gameB] = games;
  assert(gameA && gameB && gameA.id !== gameB.id, 'setup requires two active games');
  const region = await prisma.region.findFirstOrThrow({ where: { isActive: true } });
  const player = await prisma.account.create({ data: { email: `player.${suffix}@pintoo.local`, passwordHash: 'test', capabilities: { create: { capability: Capability.PLAYER } } } });
  const noProfile = await prisma.account.create({ data: { email: `noprofile.${suffix}@pintoo.local`, passwordHash: 'test', capabilities: { create: { capability: Capability.PLAYER } } } });
  const player2 = await prisma.account.create({ data: { email: `player2.${suffix}@pintoo.local`, passwordHash: 'test', capabilities: { create: { capability: Capability.PLAYER } } } });
  const admin = await prisma.account.create({ data: { email: `admin.${suffix}@pintoo.local`, passwordHash: 'test' } });
  fixture.accountIds.push(player.id, noProfile.id, player2.id, admin.id);
  const permission = await prisma.permission.upsert({ where: { code: 'platform.manage' }, update: {}, create: { code: 'platform.manage' } });
  const role = await prisma.role.upsert({ where: { name: 'SUPER_ADMIN' }, update: {}, create: { name: 'SUPER_ADMIN' } });
  await prisma.rolePermission.upsert({ where: { roleId_permissionId: { roleId: role.id, permissionId: permission.id } }, update: {}, create: { roleId: role.id, permissionId: permission.id } });
  await prisma.adminRoleAssignment.create({ data: { accountId: admin.id, roleId: role.id, scopeType: ScopeType.GLOBAL } });
  await prisma.gameProfile.create({ data: { accountId: player.id, gameId: gameA.id, ign: `IGN${suffix}`, status: 'ACTIVE' } });
  await prisma.gameProfile.create({ data: { accountId: player.id, gameId: gameB.id, ign: `IGNB${suffix}`, status: 'ACTIVE' } });
  await prisma.gameProfile.create({ data: { accountId: player2.id, gameId: gameA.id, ign: `IGN2${suffix}`, status: 'ACTIVE' } });
  const [playerToken, noProfileToken, adminToken, player2Token] = await Promise.all([session(player.id), session(noProfile.id), session(admin.id), session(player2.id)]);
  const headers = (token: string) => ({ Cookie: `pintoo_session=${token}; pintoo_csrf=test`, 'x-csrf-token': 'test', 'content-type': 'application/json' });

  // A. Player creates team
  const created = await fetch(`${base}/player/teams`, { method: 'POST', headers: headers(playerToken), body: JSON.stringify({ name: `Alpha Squad ${suffix}`, gameId: gameA.id, regionId: region.id }) });
  assert(created.ok, 'A. player creates team failed');
  const team = (await created.json() as { data: { id: string; status: string; leaderAccountId: string } }).data;

  // B. creator becomes LEADER
  const member = await prisma.teamMember.findFirstOrThrow({ where: { teamId: team.id, accountId: player.id } });
  assert(member.role === 'LEADER' && member.status === 'ACTIVE', 'B. creator is not LEADER');

  // C. status PENDING
  assert(team.status === 'PENDING', 'C. status is not PENDING');

  // D. duplicate name/game/region rejected (different player, same normalized name)
  const dup = await fetch(`${base}/player/teams`, { method: 'POST', headers: headers(player2Token), body: JSON.stringify({ name: `alpha squad ${suffix}`, gameId: gameA.id, regionId: region.id }) });
  assert(dup.status === 409 && ((await dup.json() as { message?: string }).message ?? '').includes('TEAM NAME ALREADY EXISTS'), 'D. duplicate not rejected');

  // E. player without matching GameProfile rejected
  const noProf = await fetch(`${base}/player/teams`, { method: 'POST', headers: headers(noProfileToken), body: JSON.stringify({ name: `No Prof ${suffix}`, gameId: gameA.id, regionId: region.id }) });
  assert(noProf.status === 400, 'E. missing profile not rejected');

  // F. second active/pending same-game team blocked (different unique name)
  const second = await fetch(`${base}/player/teams`, { method: 'POST', headers: headers(playerToken), body: JSON.stringify({ name: `Second Squad ${suffix}`, gameId: gameA.id, regionId: region.id }) });
  assert(second.status === 409, 'F. duplicate active membership allowed');

  // G. different game team allowed
  const other = await fetch(`${base}/player/teams`, { method: 'POST', headers: headers(playerToken), body: JSON.stringify({ name: `Beta Squad ${suffix}`, gameId: gameB.id, regionId: region.id }) });
  assert(other.ok, 'G. other-game team blocked');
  const teamB = (await other.json() as { data: { id: string } }).data;
  fixture.teamIds.push(team.id, teamB.id);

  // I. normal Player approve endpoint rejected
  const playerApprove = await fetch(`${base}/admin/teams/${team.id}/approve`, { method: 'POST', headers: headers(playerToken), body: '{}' });
  assert(playerApprove.status === 403, 'I. player approve not forbidden');

  // H. Super Admin approve
  const approved = await fetch(`${base}/admin/teams/${team.id}/approve`, { method: 'POST', headers: headers(adminToken), body: '{}' });
  assert(approved.ok, 'H. admin approve failed');

  // J. approved team returned by Player Team API
  const readBack = await fetch(`${base}/player/team?gameId=${gameA.id}`, { headers: { Cookie: `pintoo_session=${playerToken}` } });
  const readData = (await readBack.json() as { data: { team: { id: string; status: string } | null } }).data;
  assert(readData.team?.id === team.id && readData.team.status === 'APPROVED', 'J. approved team missing from player API');

  // K. rejected team preserves record/reason
  const rejected = await fetch(`${base}/admin/teams/${teamB.id}/reject`, { method: 'POST', headers: headers(adminToken), body: JSON.stringify({ reason: 'Test rejection reason' }) });
  assert(rejected.ok, 'K. admin reject failed');
  const savedTeam = await prisma.team.findUniqueOrThrow({ where: { id: teamB.id } });
  const audit = await prisma.auditLog.findFirstOrThrow({ where: { action: 'TEAM_REJECTED', entityId: teamB.id } });
  assert(savedTeam.status === 'REJECTED' && audit.reason === 'Test rejection reason', 'K. record/reason lost');

  console.log('TEAM INTEGRATION TEST: ALL PASS');
} finally { await child.kill(); await cleanupFixtures(prisma, fixture); await prisma.$disconnect(); }
}
void main();
