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
import { BloodRequestsService } from './blood-requests.service';
import {
  CreateBloodRequestDto,
  UrgentBloodRequestsQueryDto,
} from './dto/blood-request.dto';

@ApiTags('Public Blood Requests')
@Controller('blood-requests')
export class BloodRequestsController {
  constructor(private readonly bloodRequestsService: BloodRequestsService) {}

  @Public()
  @Post()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({
    summary:
      'Submit a blood request (remains PENDING until verified and published by admin)',
  })
  create(@Body() dto: CreateBloodRequestDto, @Req() req: Request) {
    return this.bloodRequestsService.createRequest(dto, {
      ipAddress: req.ip || req.socket.remoteAddress,
      userAgent: req.headers['user-agent'],
      correlationId: req.headers['x-correlation-id'] as string | undefined,
    });
  }

  @Public()
  @Get('urgent')
  @ApiOperation({
    summary: 'List verified, published, non-expired public urgent blood requests',
  })
  listUrgent(@Query() query: UrgentBloodRequestsQueryDto) {
    return this.bloodRequestsService.listUrgentPublicRequests(query);
  }

  @Public()
  @Get(':id')
  @ApiOperation({
    summary: 'Get a single verified, published, non-expired blood request',
  })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.bloodRequestsService.getPublicRequestById(id);
  }
}
