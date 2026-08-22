import { PrismaClient } from '@prisma/client';

if (process.env.NODE_ENV === 'production' || !process.env.DATABASE_URL?.includes('pintoo_dev'))
  throw new Error('Refusing tournament cleanup outside pintoo_dev development database.');

const prisma = new PrismaClient();
async function main() {
  const before = await Promise.all([prisma.tournament.count(), prisma.tournamentRegistration.count(), prisma.tournamentRoster.count(), prisma.tournamentRosterMember.count(), prisma.tournamentFeeRecord.count(), prisma.auditLog.count({ where: { entityType: 'TOURNAMENT' } })]);
  await prisma.$transaction(async (tx) => {
    await tx.tournamentRosterMember.deleteMany();
    await tx.tournamentRoster.deleteMany();
    await tx.tournamentRegistration.deleteMany();
    await tx.tournamentFeeRecord.deleteMany();
    await tx.sponsorPlacement.deleteMany({ where: { tournamentId: { not: null } } });
    await tx.auditLog.deleteMany({ where: { entityType: 'TOURNAMENT' } });
    await tx.tournament.deleteMany();
  });
  const after = await Promise.all([prisma.tournament.count(), prisma.tournamentRegistration.count(), prisma.tournamentRoster.count(), prisma.tournamentRosterMember.count(), prisma.tournamentFeeRecord.count(), prisma.auditLog.count({ where: { entityType: 'TOURNAMENT' } })]);
  console.log({ before, after });
}
void main().finally(() => prisma.$disconnect());
