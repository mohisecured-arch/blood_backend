import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RoleName } from '@prisma/client';
import { Request } from 'express';
import { Roles } from '../../common/decorators/auth.decorators';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { PaginationQueryDto } from '../../common/utils/pagination.dto';
import { NotificationsService } from '../notifications/notifications.service';
import { DonorsService } from './donors.service';
import {
  UpdateDonorAvailabilityDto,
  UpdateDonorConsentDto,
  UpdateDonorProfileDto,
} from './dto/donor.dto';

@ApiTags('Donor Portal')
@ApiBearerAuth()
@UseGuards(RolesGuard)
@Roles(RoleName.DONOR)
@Controller('donor')
export class DonorPortalController {
  constructor(
    private readonly donorsService: DonorsService,
    private readonly notificationsService: NotificationsService,
  ) {}

  private assertDonorId(user: AuthenticatedUser): string {
    if (!user.donorId) {
      throw new ForbiddenException('No active donor profile associated with this account');
    }
    return user.donorId;
  }

  @Get('profile')
  @ApiOperation({ summary: 'Get authenticated donor own profile' })
  getProfile(@CurrentUser() user: AuthenticatedUser) {
    this.assertDonorId(user);
    return this.donorsService.getOwnProfile(user.userId);
  }

  @Put('profile')
  @ApiOperation({ summary: 'Update authenticated donor own profile' })
  updateProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateDonorProfileDto,
  ) {
    this.assertDonorId(user);
    return this.donorsService.updateOwnProfile(user.userId, dto);
  }

  @Patch('availability')
  @ApiOperation({ summary: 'Toggle donor availability status' })
  updateAvailability(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateDonorAvailabilityDto,
  ) {
    this.assertDonorId(user);
    return this.donorsService.updateOwnAvailability(user.userId, dto);
  }

  @Get('donation-history')
  @ApiOperation({ summary: 'Get authenticated donor donation history' })
  getDonationHistory(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: PaginationQueryDto,
  ) {
    this.assertDonorId(user);
    return this.donorsService.getOwnDonationHistory(
      user.userId,
      query.page ?? 1,
      query.limit ?? 12,
    );
  }

  @Get('notifications')
  @ApiOperation({ summary: 'Get authenticated donor notifications' })
  getNotifications(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: PaginationQueryDto,
  ) {
    const donorId = this.assertDonorId(user);
    return this.notificationsService.getDonorNotifications(
      donorId,
      query.page ?? 1,
      query.limit ?? 12,
    );
  }

  @Patch('notifications/:id/read')
  @ApiOperation({ summary: 'Mark a donor notification as read' })
  markNotificationRead(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const donorId = this.assertDonorId(user);
    return this.notificationsService.markAsRead(id, donorId);
  }

  @Put('consents')
  @ApiOperation({ summary: 'Update or withdraw donor contact sharing consent' })
  updateConsents(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateDonorConsentDto,
    @Req() req: Request,
  ) {
    this.assertDonorId(user);
    return this.donorsService.updateOwnConsents(
      user.userId,
      dto,
      req.ip || req.socket.remoteAddress,
    );
  }

  @Post('deletion-request')
  @ApiOperation({ summary: 'Withdraw all consents and deactivate donor profile' })
  requestDeletion(@CurrentUser() user: AuthenticatedUser) {
    this.assertDonorId(user);
    return this.donorsService.requestAccountDeletion(user.userId);
  }
}
