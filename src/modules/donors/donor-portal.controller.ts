import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RoleName } from '@prisma/client';
import { Request } from 'express';
import { MAX_DONOR_PHOTO_BYTES } from '../storage/storage.service';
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
  DonorAssignedRequestStageDto,
  DonorAssignmentResponseDto,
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

  @Get('dashboard')
  @ApiOperation({ summary: 'Get authenticated donor dashboard KPIs and summaries' })
  getDashboard(@CurrentUser() user: AuthenticatedUser) {
    this.assertDonorId(user);
    return this.donorsService.getOwnDashboard(user.userId);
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

  @Post('profile/photo')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload or replace authenticated donor own profile photo (JPG, PNG, WebP <= 2 MB)' })
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_DONOR_PHOTO_BYTES },
    }),
  )
  uploadProfilePhoto(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file: Express.Multer.File,
  ) {
    this.assertDonorId(user);
    return this.donorsService.uploadOwnPhoto(user.userId, file);
  }

  @Delete('profile/photo')
  @ApiOperation({ summary: 'Remove authenticated donor own profile photo' })
  removeProfilePhoto(@CurrentUser() user: AuthenticatedUser) {
    this.assertDonorId(user);
    return this.donorsService.removeOwnPhoto(user.userId);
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
  @ApiOperation({ summary: 'Get officially confirmed donor donation history' })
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

  @Get('receivers')
  @ApiOperation({
    summary:
      'Get privacy-protected list of officially confirmed recipients who received blood from this donor',
  })
  getReceivers(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: PaginationQueryDto,
  ) {
    this.assertDonorId(user);
    return this.donorsService.getOwnReceivers(
      user.userId,
      query.page ?? 1,
      query.limit ?? 20,
    );
  }

  @Get('assigned-requests')
  @ApiOperation({ summary: 'List blood requests assigned to the authenticated donor' })
  getAssignedRequests(@CurrentUser() user: AuthenticatedUser) {
    this.assertDonorId(user);
    return this.donorsService.getOwnAssignedRequests(user.userId);
  }

  @Get('assigned-requests/:id')
  @ApiOperation({ summary: 'Get a single assigned blood request or assignment detail' })
  getAssignedRequestById(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    this.assertDonorId(user);
    return this.donorsService.getOwnAssignedRequestById(user.userId, id);
  }

  @Patch('assigned-requests/:id/respond')
  @ApiOperation({
    summary:
      'Respond to an assignment (ACCEPT, DECLINE, ON_THE_WAY, UNAVAILABLE). Donors cannot confirm BLOOD_RECEIVED.',
  })
  respondToAssignment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DonorAssignmentResponseDto,
  ) {
    this.assertDonorId(user);
    return this.donorsService.respondToAssignment(user.userId, id, dto);
  }

  @Patch('assigned-requests/:id/stage')
  @ApiOperation({
    summary:
      'Update tracking stage of an assigned blood request (DONOR_ACCEPTED, DONOR_DECLINED, DONOR_ON_THE_WAY, DONOR_UNAVAILABLE)',
  })
  updateAssignedRequestStage(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DonorAssignedRequestStageDto,
  ) {
    this.assertDonorId(user);
    return this.donorsService.updateAssignedRequestStage(user.userId, id, dto);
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
