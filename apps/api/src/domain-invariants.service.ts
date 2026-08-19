import { BadRequestException, Injectable } from '@nestjs/common';
import { CompetitionType } from '@prisma/client';
import { PrismaService } from './prisma.service';

@Injectable()
export class DomainInvariantsService {
  constructor(private readonly prisma: PrismaService) {}

  async validateGameProfileRoles(
    gameId: string,
    primaryRoleId?: string | null,
    secondaryRoleId?: string | null,
  ) {
    const game = await this.prisma.game.findUniqueOrThrow({
      where: { id: gameId },
    });
    if (!game.supportsRoles && (primaryRoleId || secondaryRoleId))
      throw new BadRequestException('Game does not support roles.');
    for (const roleId of [primaryRoleId, secondaryRoleId].filter(
      Boolean,
    ) as string[]) {
      const role = await this.prisma.gameRole.findUniqueOrThrow({
        where: { id: roleId },
      });
      if (role.gameId !== gameId)
        throw new BadRequestException('Role does not belong to game.');
    }
  }

  async validateTeamMemberGame(teamId: string, gameId: string) {
    const team = await this.prisma.team.findUniqueOrThrow({
      where: { id: teamId },
    });
    if (team.gameId !== gameId)
      throw new BadRequestException('Team member game must match team game.');
  }

  async validateRegistrationParticipant(
    tournamentId: string,
    accountId?: string | null,
    gameProfileId?: string | null,
    teamId?: string | null,
  ) {
    const tournament = await this.prisma.tournament.findUniqueOrThrow({
      where: { id: tournamentId },
    });
    const isIndividual = Boolean(accountId && gameProfileId && !teamId);
    const isTeam = Boolean(teamId && !accountId && !gameProfileId);
    if (
      tournament.competitionType === CompetitionType.SOLO ||
      tournament.competitionType === CompetitionType.DUO
    ) {
      if (!isIndividual)
        throw new BadRequestException(
          'Solo and duo registrations require account and game profile.',
        );
    } else if (!isTeam)
      throw new BadRequestException(
        'Squad and team registrations require team.',
      );
  }
}
