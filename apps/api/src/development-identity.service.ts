import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PrismaService } from './prisma.service';

@Injectable()
export class DevelopmentIdentityService {
  constructor(private readonly prisma: PrismaService) {}

  async requirePlayerAccountId() {
    if (process.env.NODE_ENV === 'production')
      throw new UnauthorizedException();
    const account = await this.prisma.account.findUnique({
      where: { email: 'dev.player@pintoo.local' },
      select: { id: true },
    });
    if (!account)
      throw new UnauthorizedException('Development player is unavailable.');
    return account.id;
  }
}
