import {
  Controller,
  Get,
  Param,
  Post,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request, Response } from 'express';
import { AuthContextService } from './auth-context.service';
import { MediaService } from './media.service';
@Controller('media')
export class MediaController {
  constructor(
    private readonly media: MediaService,
    private readonly context: AuthContextService,
  ) {}
  @Post('upload')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 5 * 1024 * 1024, files: 1 },
    }),
  )
  async upload(
    @Req() request: Request,
    @UploadedFile()
    file: {
      buffer: Buffer;
      mimetype: string;
      size: number;
      originalname: string;
    },
  ) {
    this.context.assertCsrf(request);
    return {
      data: await this.media.upload(
        await this.context.requireAnyCapability(request, 'PLAYER', 'ORGANIZER'),
        file,
      ),
    };
  }
  @Get(':id') async file(@Param('id') id: string, @Res() response: Response) {
    const { asset, bytes } = await this.media.file(id);
    response.type(asset.mimeType).send(bytes);
  }
}
