import { createHash, randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { ScopeType } from '@prisma/client';
import { apiEnv, cleanupFixtures, prisma } from './test-db';

const hash = (token: string) => createHash('sha256').update(token).digest('hex');
function assert(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }
async function start() { const child = spawn('node', ['dist/src/main.js'], { env: { ...apiEnv, NODE_ENV: 'production', PORT: '3108' }, stdio: 'ignore' }); for (let i = 0; i < 20; i++) { try { await fetch('http://localhost:3108/v1/health'); return child; } catch { await new Promise((resolve) => setTimeout(resolve, 200)); } } throw new Error('API did not start'); }
async function session(accountId: string) { const token = randomBytes(32).toString('base64url'); await prisma.session.create({ data: { accountId, tokenHash: hash(token), expiresAt: new Date(Date.now() + 60000) } }); return token; }
async function main() {
  const child = await start(); const suffix = Date.now();
  const fixture = { accountIds: [] as string[] };
  try {
    const admin = await prisma.account.create({ data: { email: `admin.${suffix}@pintoo.local`, passwordHash: 'test' } });
    const player = await prisma.account.create({ data: { email: `player.${suffix}@pintoo.local`, passwordHash: 'test' } });
    const permission = await prisma.permission.upsert({ where: { code: 'platform.manage' }, update: {}, create: { code: 'platform.manage' } });
    const role = await prisma.role.upsert({ where: { name: 'SUPER_ADMIN' }, update: {}, create: { name: 'SUPER_ADMIN' } });
    await prisma.rolePermission.upsert({ where: { roleId_permissionId: { roleId: role.id, permissionId: permission.id } }, update: {}, create: { roleId: role.id, permissionId: permission.id } });
    await prisma.adminRoleAssignment.create({ data: { accountId: admin.id, roleId: role.id, scopeType: ScopeType.GLOBAL } }); fixture.accountIds.push(admin.id, player.id);
    const adminToken = await session(admin.id); const playerToken = await session(player.id);
    assert((await fetch('http://localhost:3108/v1/admin/dashboard')).status === 401, 'anonymous admin dashboard');
    assert((await fetch('http://localhost:3108/v1/admin/dashboard', { headers: { Cookie: `pintoo_session=${playerToken}` } })).status === 403, 'player admin dashboard');
    const dashboard = await fetch('http://localhost:3108/v1/admin/dashboard', { headers: { Cookie: `pintoo_session=${adminToken}` } }); assert(dashboard.ok, 'super admin dashboard');
    const me = await fetch('http://localhost:3108/v1/auth/me', { headers: { Cookie: `pintoo_session=${adminToken}` } }); const viewer = await me.json(); assert(me.ok && viewer.data.account.adminRoles.some((item: { role: string; scopeType: string; scopeId: null }) => item.role === 'SUPER_ADMIN' && item.scopeType === 'GLOBAL' && item.scopeId === null), 'admin auth context');
    console.log('Admin integration tests passed');
  } finally { child.kill(); await cleanupFixtures(prisma, fixture); await prisma.$disconnect(); }
}
void main();
