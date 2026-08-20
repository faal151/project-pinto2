import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AssetVisibility } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { PrismaService } from './prisma.service';

const types = new Map([
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
]);
@Injectable()
export class MediaService {
  constructor(private readonly prisma: PrismaService) {}
  async upload(
    accountId: string,
    file?: {
      buffer: Buffer;
      mimetype: string;
      size: number;
      originalname: string;
    },
  ) {
    if (!file || !types.has(file.mimetype))
      throw new BadRequestException(
        'ONLY JPG, PNG, OR WEBP IMAGES ARE ALLOWED.',
      );
    if (file.size > 5 * 1024 * 1024)
      throw new BadRequestException('IMAGE MUST BE 5 MB OR SMALLER.');
    const folder = join(process.cwd(), 'uploads');
    await mkdir(folder, { recursive: true });
    const path = `${randomUUID()}${types.get(file.mimetype) ?? extname(file.originalname)}`;
    await writeFile(join(folder, path), file.buffer);
    const asset = await this.prisma.mediaAsset.create({
      data: {
        ownerAccountId: accountId,
        path,
        mimeType: file.mimetype,
        size: file.size,
        visibility: AssetVisibility.PUBLIC,
      },
    });
    return {
      id: asset.id,
      url: `/media/${asset.id}`,
      mimeType: asset.mimeType,
      width: null,
      height: null,
    };
  }
  async attachable(accountId: string, id?: string | null) {
    if (!id) return null;
    const asset = await this.prisma.mediaAsset.findFirst({
      where: { id, ownerAccountId: accountId },
    });
    if (!asset)
      throw new BadRequestException(
        'MEDIA ASSET IS NOT AVAILABLE FOR THIS ORGANIZER.',
      );
    return asset.id;
  }
  async file(id: string) {
    const asset = await this.prisma.mediaAsset.findFirst({
      where: { id, visibility: AssetVisibility.PUBLIC },
    });
    if (!asset) throw new NotFoundException('Media not found.');
    return {
      asset,
      bytes: await readFile(join(process.cwd(), 'uploads', asset.path)),
    };
  }
  url(id?: string | null) {
    return id ? `/media/${id}` : null;
  }
}
