import { BadRequestException } from '@nestjs/common';
import { StorageService } from './storage.service';

describe('StorageService', () => {
  const service = new StorageService();

  it('validates JPEG, PNG, and WebP magic bytes cleanly', () => {
    const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const webp = Buffer.from([
      0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
    ]);

    expect(service.validateImageBuffer(jpg, 'image/jpeg')).toEqual({
      ext: 'jpg',
      mimeType: 'image/jpeg',
    });
    expect(service.validateImageBuffer(png, 'image/png')).toEqual({
      ext: 'png',
      mimeType: 'image/png',
    });
    expect(service.validateImageBuffer(webp, 'image/webp')).toEqual({
      ext: 'webp',
      mimeType: 'image/webp',
    });
  });

  it('rejects oversized or spoofed non-image payloads', () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
    expect(() => service.validateImageBuffer(svg, 'image/png')).toThrow(
      BadRequestException,
    );

    const oversized = Buffer.alloc(2 * 1024 * 1024 + 5, 0xff);
    expect(() => service.validateImageBuffer(oversized, 'image/jpeg')).toThrow(
      BadRequestException,
    );
  });
});
