import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { DomainInvariantsService } from './domain-invariants.service';
import { HealthController } from './health.controller';
import { PrismaService } from './prisma.service';
import { ReadModelsController } from './read-models.controller';
import { ReadModelsService } from './read-models.service';
import { DevelopmentIdentityService } from './development-identity.service';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { AuthContextService } from './auth-context.service';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { OrganizerController } from './organizer.controller';
import { OrganizerService } from './organizer.service';
import { MediaController } from './media.controller';
import { MediaService } from './media.service';

@Module({
  imports: [],
  controllers: [
    AppController,
    HealthController,
    ReadModelsController,
    AuthController,
    AdminController,
    OrganizerController,
    MediaController,
  ],
  providers: [
    AppService,
    PrismaService,
    DomainInvariantsService,
    ReadModelsService,
    DevelopmentIdentityService,
    AuthService,
    AuthContextService,
    AdminService,
    OrganizerService,
    MediaService,
  ],
})
export class AppModule {}
