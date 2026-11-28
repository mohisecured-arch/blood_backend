import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

export const MAX_DONOR_PHOTO_BYTES = 2 * 1024 * 1024; // 2 MB

const SAFE_DONOR_KEY_RE =
  /^donors\/[a-zA-Z0-9-]{4,64}\/[a-zA-Z0-9-]{8,64}\.(jpg|jpeg|png|webp)$/;

@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private readonly uploadRoot: string;
  private readonly s3Client: S3Client | null = null;
  private readonly s3Bucket: string | null = null;
  private readonly s3PublicBaseUrl: string | null = null;

  constructor(@Optional() private readonly configService?: ConfigService) {
    const rawUploadDir =
      this.configService?.get<string>('UPLOAD_DIR') ||
      process.env.UPLOAD_DIR ||
      './uploads';
    this.uploadRoot = path.resolve(rawUploadDir);

    const bucket =
      this.configService?.get<string>('S3_BUCKET')?.trim() ||
      process.env.S3_BUCKET?.trim() ||
      '';
    const accessKeyId =
      this.configService?.get<string>('S3_ACCESS_KEY_ID')?.trim() ||
      process.env.S3_ACCESS_KEY_ID?.trim() ||
      '';
    const secretAccessKey =
      this.configService?.get<string>('S3_SECRET_ACCESS_KEY')?.trim() ||
      process.env.S3_SECRET_ACCESS_KEY?.trim() ||
      '';

    if (bucket && accessKeyId && secretAccessKey) {
      const region =
        this.configService?.get<string>('S3_REGION')?.trim() ||
        process.env.S3_REGION?.trim() ||
        'ap-southeast-1';
      const endpoint =
        this.configService?.get<string>('S3_ENDPOINT')?.trim() ||
        process.env.S3_ENDPOINT?.trim() ||
        undefined;

      this.s3Bucket = bucket;
      this.s3PublicBaseUrl =
        this.configService?.get<string>('S3_PUBLIC_BASE_URL')?.trim() ||
        process.env.S3_PUBLIC_BASE_URL?.trim() ||
        null;
      this.s3Client = new S3Client({
        region,
        ...(endpoint ? { endpoint, forcePathStyle: true } : {}),
        credentials: { accessKeyId, secretAccessKey },
      });
    }
  }

  validateImageBuffer(
    buffer: Buffer | undefined | null,
    declaredMime?: string,
  ): { ext: 'jpg' | 'png' | 'webp'; mimeType: string } {
    if (!buffer || buffer.byteLength === 0) {
      throw new BadRequestException('Image file is required');
    }
    if (buffer.byteLength > MAX_DONOR_PHOTO_BYTES) {
      throw new BadRequestException(
        'Image file exceeds the maximum allowed size of 2 MB',
      );
    }

    const allowedMimes = new Set([
      'image/jpeg',
      'image/jpg',
      'image/png',
      'image/webp',
    ]);
    if (declaredMime && !allowedMimes.has(declaredMime.toLowerCase())) {
      throw new BadRequestException(
        'Only JPG, JPEG, PNG, and WebP images are supported',
      );
    }

    // Verify magic bytes so non-image or spoofed payloads (SVG/HTML/executables) are blocked
    if (
      buffer.byteLength >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff
    ) {
      return { ext: 'jpg', mimeType: 'image/jpeg' };
    }
    if (
      buffer.byteLength >= 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    ) {
      return { ext: 'png', mimeType: 'image/png' };
    }
    if (
      buffer.byteLength >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    ) {
      return { ext: 'webp', mimeType: 'image/webp' };
    }

    throw new BadRequestException(
      'Invalid image content. Please upload a valid JPG, JPEG, PNG, or WebP file.',
    );
  }

  async uploadDonorAvatar(
    donorId: string,
    file: { buffer: Buffer; originalname?: string; mimetype?: string },
  ): Promise<{ key: string; url: string; storageProvider: 's3' | 'local' }> {
    const safeDonorId = donorId.replace(/[^a-zA-Z0-9-]/g, '');
    if (!safeDonorId) {
      throw new BadRequestException('Invalid donor identifier for upload');
    }

    const { ext, mimeType } = this.validateImageBuffer(
      file.buffer,
      file.mimetype,
    );
    const key = `donors/${safeDonorId}/${randomUUID()}.${ext}`;

    if (this.s3Client && this.s3Bucket) {
      await this.s3Client.send(
        new PutObjectCommand({
          Bucket: this.s3Bucket,
          Key: key,
          Body: file.buffer,
          ContentType: mimeType,
          CacheControl: 'public, max-age=31536000',
        }),
      );

      const url = this.s3PublicBaseUrl
        ? `${this.s3PublicBaseUrl.replace(/\/$/, '')}/${key}`
        : `/api/v1/media/${key}`;
      return { key, url, storageProvider: 's3' };
    }

    const dirPath = path.join(this.uploadRoot, 'donors', safeDonorId);
    await fs.promises.mkdir(dirPath, { recursive: true });
    const targetPath = path.join(this.uploadRoot, key);
    await fs.promises.writeFile(targetPath, file.buffer);

    return {
      key,
      url: `/api/v1/media/${key}`,
      storageProvider: 'local',
    };
  }

  async deleteStoredObject(key?: string | null): Promise<void> {
    const trimmed = key?.trim();
    if (!trimmed || !SAFE_DONOR_KEY_RE.test(trimmed)) {
      return;
    }

    if (this.s3Client && this.s3Bucket) {
      try {
        await this.s3Client.send(
          new DeleteObjectCommand({
            Bucket: this.s3Bucket,
            Key: trimmed,
          }),
        );
      } catch (err) {
        this.logger.warn(
          `S3 delete failed for ${trimmed}: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
      return;
    }

    const resolved = path.resolve(this.uploadRoot, trimmed);
    if (!resolved.startsWith(this.uploadRoot)) {
      return;
    }
    try {
      await fs.promises.unlink(resolved);
    } catch {
      // Ignore missing files on disk
    }
  }

  async readStoredObject(
    key: string,
  ): Promise<{ buffer: Buffer; mimeType: string }> {
    const clean = key.replace(/^\/+/, '');
    if (!SAFE_DONOR_KEY_RE.test(clean)) {
      throw new NotFoundException('Media object not found');
    }

    const ext = path.extname(clean).toLowerCase();
    const mimeType =
      ext === '.png'
        ? 'image/png'
        : ext === '.webp'
          ? 'image/webp'
          : 'image/jpeg';

    if (this.s3Client && this.s3Bucket) {
      try {
        const res = await this.s3Client.send(
          new GetObjectCommand({ Bucket: this.s3Bucket, Key: clean }),
        );
        const bytes = await res.Body?.transformToByteArray();
        if (!bytes) {
          throw new NotFoundException('Media object not found');
        }
        return { buffer: Buffer.from(bytes), mimeType };
      } catch {
        throw new NotFoundException('Media object not found');
      }
    }

    const resolved = path.resolve(this.uploadRoot, clean);
    if (!resolved.startsWith(this.uploadRoot)) {
      throw new NotFoundException('Media object not found');
    }
    try {
      const buffer = await fs.promises.readFile(resolved);
      return { buffer, mimeType };
    } catch {
      throw new NotFoundException('Media object not found');
    }
  }

  async readBundledAsset(
    folder: 'portraits' | 'campaigns',
    fileName: string,
  ): Promise<{ buffer: Buffer; mimeType: string }> {
    const clean = fileName.trim();
    if (!/^[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/.test(clean)) {
      throw new NotFoundException('Media asset not found');
    }

    const candidates = [
      path.resolve(process.cwd(), 'assets', folder, clean),
      path.resolve(__dirname, '../../../assets', folder, clean),
    ];

    const ext = path.extname(clean).toLowerCase();
    const mimeType =
      ext === '.png'
        ? 'image/png'
        : ext === '.webp'
          ? 'image/webp'
          : 'image/jpeg';

    for (const candidate of candidates) {
      const allowedRoot = path.resolve(path.dirname(candidate), '..');
      if (!candidate.startsWith(allowedRoot)) continue;
      try {
        const buffer = await fs.promises.readFile(candidate);
        return { buffer, mimeType };
      } catch {
        // Try next candidate
      }
    }

    throw new NotFoundException('Media asset not found');
  }
}
