import { PrismaClient } from '@prisma/client';

const url = process.env.TEST_DATABASE_URL;

if (!url || !/\/pintoo_test([?#]|$)/.test(url))
  throw new Error(
    'TEST_DATABASE_URL must point at the pintoo_test database. Integration tests refuse to run against any other database.',
  );

export const testUrl: string = url;

export const prisma = new PrismaClient({ datasources: { db: { url } } });

export const apiEnv: NodeJS.ProcessEnv = { ...process.env, DATABASE_URL: url };

export type FixtureIds = { accountIds?: string[]; teamIds?: string[]; tournamentIds?: string[] };

export async function cleanupFixtures(db: PrismaClient, ids: FixtureIds): Promise<void> {
  const a = ids.accountIds ?? [];
  const t = ids.teamIds ?? [];
  const tt = ids.tournamentIds ?? [];
  await db.$transaction([
    db.tournamentRosterMember.deleteMany({ where: { roster: { registration: { OR: [{ tournamentId: { in: tt } }, { registeredBy: { in: a } }] } } } }),
    db.tournamentRoster.deleteMany({ where: { registration: { OR: [{ tournamentId: { in: tt } }, { registeredBy: { in: a } }] } } }),
    db.tournamentRegistration.deleteMany({ where: { OR: [{ tournamentId: { in: tt } }, { registeredBy: { in: a } }, { accountId: { in: a } }, { teamId: { in: t } }] } }),
    db.tournamentFeeRecord.deleteMany({ where: { tournamentId: { in: tt } } }),
    db.auditLog.deleteMany({ where: { OR: [{ entityType: 'TOURNAMENT', entityId: { in: tt } }, { actorAccountId: { in: a } }] } }),
    db.notification.deleteMany({ where: { accountId: { in: a } } }),
    db.teamMember.deleteMany({ where: { OR: [{ teamId: { in: t } }, { accountId: { in: a } }] } }),
    db.team.deleteMany({ where: { OR: [{ id: { in: t } }, { leaderAccountId: { in: a } }] } }),
    db.tournament.deleteMany({ where: { id: { in: tt } } }),
    db.session.deleteMany({ where: { accountId: { in: a } } }),
    db.accountCapability.deleteMany({ where: { accountId: { in: a } } }),
    db.gameProfile.deleteMany({ where: { accountId: { in: a } } }),
    db.profile.deleteMany({ where: { accountId: { in: a } } }),
    db.adminRoleAssignment.deleteMany({ where: { accountId: { in: a } } }),
    db.account.deleteMany({ where: { id: { in: a } } }),
  ]);
}
