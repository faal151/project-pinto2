import { PrismaClient, EntityStatus } from '@prisma/client';

const prisma = new PrismaClient();
async function main() {
  if (process.env.NODE_ENV === 'production') throw new Error('Reference seed is disabled in production.');
  const indonesia = await prisma.region.upsert({ where: { slug: 'indonesia' }, update: {}, create: { name: 'Indonesia', slug: 'indonesia', type: 'COUNTRY' } });
  const aceh = await prisma.region.upsert({ where: { slug: 'aceh' }, update: { parentId: indonesia.id }, create: { name: 'Aceh', slug: 'aceh', type: 'PROVINCE', parentId: indonesia.id } });
  await prisma.region.upsert({ where: { slug: 'aceh-tengah' }, update: { parentId: aceh.id, isActive: true }, create: { name: 'Aceh Tengah', slug: 'aceh-tengah', type: 'REGENCY_CITY', parentId: aceh.id, isActive: true } });
  const gameSeeds: Array<[string, string, boolean]> = [['Mobile Legends','mobile-legends',true],['Free Fire','free-fire',false],['PUBG Mobile','pubg-mobile',false],['eFootball','efootball',false]];
  const games = await Promise.all(gameSeeds.map(([name,slug,supportsRoles], sortOrder) => prisma.game.upsert({ where:{slug}, update:{name, supportsRoles, sortOrder}, create:{name,slug,supportsRoles,sortOrder,status:EntityStatus.ACTIVE} })));
  const mlbb = games[0];
  await Promise.all(['EXP Lane','Gold Lane','Mid Lane','Jungler','Roamer'].map((name, sortOrder) => prisma.gameRole.upsert({ where:{gameId_slug:{gameId:mlbb.id,slug:name.toLowerCase().replace(' ','-')}}, update:{name,sortOrder,isActive:true}, create:{gameId:mlbb.id,name,slug:name.toLowerCase().replace(' ','-'),sortOrder} })));
  await Promise.all([['BRONZE',1,0,499],['SILVER',2,500,999],['GOLD',3,1000,1499],['ELITE',4,1500,2499],['MASTER',5,2500,3999],['CHAMPION',6,4000,null]].map(([code,rankOrder,minimumCp,maximumCp]) => prisma.tier.upsert({ where:{gameId_code:{gameId:mlbb.id,code:String(code)}}, update:{}, create:{gameId:mlbb.id,name:String(code),code:String(code),rankOrder:Number(rankOrder),minimumCp:Number(minimumCp),maximumCp:maximumCp as number | null,visualToken:String(code).toLowerCase()} })));
  await prisma.platformFeeConfig.upsert({ where:{id:'00000000-0000-0000-0000-000000000010'}, update:{percentage:10}, create:{id:'00000000-0000-0000-0000-000000000010',percentage:10} });
  console.log('Reference data seeded (regions, games, roles, tiers, platform fee).');
}
main().finally(() => prisma.$disconnect());
