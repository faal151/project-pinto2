import { execSync } from 'node:child_process';
import { PrismaClient } from '@prisma/client';

async function main() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url || !/\/pintoo_test([?#]|$)/.test(url))
    throw new Error('Set TEST_DATABASE_URL to a pintoo_test database URL before preparing the test database.');
  const adminUrl = url.replace(/\/pintoo_test([?#]|$)/, '/postgres$1');
  const admin = new PrismaClient({ datasources: { db: { url: adminUrl } } });
  await admin.$executeRawUnsafe('CREATE DATABASE pintoo_test').catch(() => console.log('pintoo_test already exists'));
  await admin.$disconnect();
  execSync('npx prisma migrate deploy', { stdio: 'inherit', env: { ...process.env, DATABASE_URL: url } });
  execSync('npx tsx prisma/seed.ts', { stdio: 'inherit', env: { ...process.env, DATABASE_URL: url } });
  execSync('npx tsx prisma/demo-seed.ts', { stdio: 'inherit', env: { ...process.env, DATABASE_URL: url } });
  console.log('Test database pintoo_test is ready.');
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => process.exit(0));
