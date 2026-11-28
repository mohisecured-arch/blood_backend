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
  ApplicantCancelRequestDto,
  ApplicantConfirmReceiptDto,
  CreateBloodRequestDto,
  TrackingRequestOtpDto,
  TrackingVerifyOtpDto,
  UrgentBloodRequestsQueryDto,
} from './dto/blood-request.dto';

@ApiTags('Public Blood Requests')
@Controller('blood-requests')
export class BloodRequestsController {
  constructor(private readonly bloodRequestsService: BloodRequestsService) {}

  private extractMeta(req: Request) {
    return {
      ipAddress: req.ip || req.socket.remoteAddress,
      userAgent: req.headers['user-agent'],
      correlationId: req.headers['x-correlation-id'] as string | undefined,
    };
  }

  @Public()
  @Post()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({
    summary:
      'Submit a blood request (returns tracking number, URL, and private tracking token)',
  })
  create(@Body() dto: CreateBloodRequestDto, @Req() req: Request) {
    return this.bloodRequestsService.createRequest(dto, this.extractMeta(req));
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
  @Get('track/:trackingNumber')
  @ApiOperation({
    summary:
      'Track a blood request by tracking number; sensitive details require tracking token or verified OTP token',
  })
  track(
    @Param('trackingNumber') trackingNumber: string,
    @Query('token') token?: string,
    @Query('otpToken') otpToken?: string,
  ) {
    return this.bloodRequestsService.trackPublicRequest(
      trackingNumber,
      token,
      otpToken,
    );
  }

  @Public()
  @Post('track/:trackingNumber/request-otp')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({
    summary: 'Send an OTP to the applicant mobile number to unlock full tracking details',
  })
  requestTrackingOtp(
    @Param('trackingNumber') trackingNumber: string,
    @Body() dto: TrackingRequestOtpDto,
    @Req() req: Request,
  ) {
    return this.bloodRequestsService.requestTrackingOtp(
      trackingNumber,
      dto,
      this.extractMeta(req),
    );
  }

  @Public()
  @Post('track/:trackingNumber/verify-otp')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({
    summary: 'Verify tracking OTP and obtain a short-lived applicant verification token',
  })
  verifyTrackingOtp(
    @Param('trackingNumber') trackingNumber: string,
    @Body() dto: TrackingVerifyOtpDto,
    @Req() req: Request,
  ) {
    return this.bloodRequestsService.verifyTrackingOtp(
      trackingNumber,
      dto,
      this.extractMeta(req),
    );
  }

  @Public()
  @Post('track/:trackingNumber/confirm-receipt')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({
    summary: 'Verified applicant confirms blood has been received (BLOOD_RECEIVED)',
  })
  confirmReceipt(
    @Param('trackingNumber') trackingNumber: string,
    @Body() dto: ApplicantConfirmReceiptDto,
    @Req() req: Request,
  ) {
    return this.bloodRequestsService.confirmReceiptByApplicant(
      trackingNumber,
      dto,
      this.extractMeta(req),
    );
  }

  @Public()
  @Post('track/:trackingNumber/cancel')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({
    summary: 'Verified applicant cancels their blood request with a reason',
  })
  cancelByApplicant(
    @Param('trackingNumber') trackingNumber: string,
    @Body() dto: ApplicantCancelRequestDto,
    @Req() req: Request,
  ) {
    return this.bloodRequestsService.cancelByApplicant(
      trackingNumber,
      dto,
      this.extractMeta(req),
    );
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
