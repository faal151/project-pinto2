import { PrismaClient, ScopeType } from '@prisma/client';

const prisma = new PrismaClient();
const email = process.argv[2]?.trim().toLowerCase();
const roleName = process.argv[3]?.trim().toUpperCase();

async function main() {
  if (!email || roleName !== 'SUPER_ADMIN')
    throw new Error('Usage: npm run admin:promote -- <email> SUPER_ADMIN');
  const account = await prisma.account.findUnique({ where: { email } });
  if (!account) throw new Error(`Account not found: ${email}`);
  const permission = await prisma.permission.upsert({
    where: { code: 'platform.manage' },
    update: {},
    create: { code: 'platform.manage' },
  });
  const role = await prisma.role.upsert({
    where: { name: roleName },
    update: {},
    create: { name: roleName },
  });
  await prisma.rolePermission.upsert({
    where: { roleId_permissionId: { roleId: role.id, permissionId: permission.id } },
    update: {},
    create: { roleId: role.id, permissionId: permission.id },
  });
  const assignment = await prisma.adminRoleAssignment.findFirst({
    where: { accountId: account.id, roleId: role.id, scopeType: ScopeType.GLOBAL, scopeId: null },
  });
  if (!assignment) {
    await prisma.$transaction([
      prisma.adminRoleAssignment.create({ data: { accountId: account.id, roleId: role.id, scopeType: ScopeType.GLOBAL } }),
      prisma.auditLog.create({
        data: {
          action: 'ADMIN_ROLE_ASSIGNED',
          entityType: 'account',
          entityId: account.id,
          afterData: { role: roleName, scopeType: ScopeType.GLOBAL, actor: 'SYSTEM_BOOTSTRAP' },
          reason: 'Initial PINTOO Super Admin assignment',
        },
      }),
    ]);
  }
  console.log({ email: account.email, role: roleName, scopeType: ScopeType.GLOBAL, created: !assignment });
}

main().finally(() => prisma.$disconnect());
