import { Controller, Get, Param, Res } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { Public } from '../../common/decorators/auth.decorators';
import { StorageService } from './storage.service';

@ApiTags('Media Storage')
@Controller('media')
export class StorageController {
  constructor(private readonly storageService: StorageService) {}

  @Public()
  @Get('donors/:donorId/:fileName')
  @ApiOperation({ summary: 'Serve uploaded donor profile photo' })
  async getDonorAvatar(
    @Param('donorId') donorId: string,
    @Param('fileName') fileName: string,
    @Res() res: Response,
  ) {
    const key = `donors/${donorId}/${fileName}`;
    const { buffer, mimeType } = await this.storageService.readStoredObject(key);
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.send(buffer);
  }
}
