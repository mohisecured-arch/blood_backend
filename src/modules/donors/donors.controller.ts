import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Request } from 'express';
import { Public } from '../../common/decorators/auth.decorators';
import { DonorsService } from './donors.service';
import { RegisterDonorDto, SearchDonorsQueryDto } from './dto/donor.dto';

@ApiTags('Public Donors')
@Controller('donors')
export class DonorsController {
  constructor(private readonly donorsService: DonorsService) {}

  @Public()
  @Get('search')
  @ApiOperation({
    summary:
      'Search approved, available blood donors (phone numbers are never exposed in search results)',
  })
  search(@Query() query: SearchDonorsQueryDto) {
    return this.donorsService.searchPublicDonors(query);
  }

  @Public()
  @Get(':id')
  @ApiOperation({
    summary:
      'Get approved donor public profile and consented contact actions only',
  })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.donorsService.getPublicDonorById(id);
  }

  @Public()
  @Post('register')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({
    summary:
      'Register a new volunteer blood donor (remains PENDING until admin approval)',
  })
  register(@Body() dto: RegisterDonorDto, @Req() req: Request) {
    return this.donorsService.registerDonor(dto, {
      ipAddress: req.ip || req.socket.remoteAddress,
      userAgent: req.headers['user-agent'],
      correlationId: req.headers['x-correlation-id'] as string | undefined,
    });
  }
}
