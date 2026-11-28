import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Response } from 'express';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  BloodRequestStatus,
  DonorApprovalStatus,
  LocationType,
  Prisma,
  RoleName,
} from '@prisma/client';
import { Roles } from '../../common/decorators/auth.decorators';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { PaginationQueryDto } from '../../common/utils/pagination.dto';
import { AuditService } from '../audit/audit.service';
import { CampaignsService } from '../campaigns/campaigns.service';
import { ContentService } from '../content/content.service';
import { DonationsService } from '../donations/donations.service';
import {
  CreateLocationDto,
  UpdateLocationDto,
} from '../locations/dto/location.dto';
import { LocationsService } from '../locations/locations.service';
import { ReportsService } from '../reports/reports.service';
import { UsersService } from '../users/users.service';
import { AdminService } from './admin.service';
import {
  AdminAssignDonorDto,
  AdminAssignDonorsDto,
  AdminAssignmentsQueryDto,
  AdminAuditQueryDto,
  AdminConfirmBloodReceiptDto,
  AdminCorrectDonationDto,
  AdminCreateUserDto,
  AdminDecisionDto,
  AdminDonorsQueryDto,
  AdminRecordDonationDto,
  AdminRejectDto,
  AdminReportQueryDto,
  AdminRequestsQueryDto,
  AdminTrackingQueryDto,
  AdminUpdateAssignmentDto,
  AdminUpdateContentDto,
  AdminUpdateDonorDto,
  AdminUpdateSelfProfileDto,
  AdminUpdateSettingDto,
  AdminUpdateTrackingStageDto,
  AdminUpdateUserDto,
  AdminUpdateUserStatusDto,
  AdminUpsertCampaignDto,
  AdminUpsertFaqDto,
} from './dto/admin.dto';

@ApiTags('Administration')
@ApiBearerAuth()
@UseGuards(RolesGuard)
@Roles(RoleName.SUPER_ADMIN, RoleName.ADMIN)
@Controller('admin')
export class AdminController {
  constructor(
    private readonly adminService: AdminService,
    private readonly reportsService: ReportsService,
    private readonly donationsService: DonationsService,
    private readonly campaignsService: CampaignsService,
    private readonly locationsService: LocationsService,
    private readonly contentService: ContentService,
    private readonly usersService: UsersService,
    private readonly auditService: AuditService,
  ) {}

  @Get('dashboard')
  @ApiOperation({ summary: 'Get admin dashboard operational summary' })
  getDashboard() {
    return this.reportsService.getAdminDashboard();
  }

  // --- Donors Management ---
  @Get('donors')
  @ApiOperation({ summary: 'List all donors with admin filters' })
  listDonors(@Query() query: AdminDonorsQueryDto) {
    return this.adminService.listDonors(query);
  }

  @Get('donors/pending')
  @ApiOperation({ summary: 'List donors awaiting verification approval' })
  listPendingDonors(@Query() query: PaginationQueryDto) {
    return this.adminService.listDonors({
      ...query,
      approvalStatus: DonorApprovalStatus.PENDING,
    });
  }

  @Get('donors/:id')
  @ApiOperation({ summary: 'Get full donor details, consents, and status history' })
  getDonor(@Param('id', ParseUUIDPipe) id: string) {
    return this.adminService.getDonorDetails(id);
  }

  @Patch('donors/:id')
  @ApiOperation({ summary: 'Edit donor profile information and photo' })
  updateDonor(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminUpdateDonorDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.adminService.updateDonorDetails(
      id,
      dto,
      user.userId,
      user.roles[0],
    );
  }

  @Post('donors/:id/approve')
  @ApiOperation({ summary: 'Approve a pending or suspended donor' })
  approveDonor(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminDecisionDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.adminService.transitionDonorStatus({
      donorId: id,
      newStatus: DonorApprovalStatus.APPROVED,
      actorUserId: user.userId,
      actorRole: user.roles[0],
      reason: dto.reason,
    });
  }

  @Post('donors/:id/reject')
  @ApiOperation({ summary: 'Reject a donor application with reason' })
  rejectDonor(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminRejectDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.adminService.transitionDonorStatus({
      donorId: id,
      newStatus: DonorApprovalStatus.REJECTED,
      actorUserId: user.userId,
      actorRole: user.roles[0],
      reason: dto.reason,
    });
  }

  @Post('donors/:id/suspend')
  @ApiOperation({ summary: 'Suspend an approved donor profile' })
  suspendDonor(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminDecisionDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.adminService.transitionDonorStatus({
      donorId: id,
      newStatus: DonorApprovalStatus.SUSPENDED,
      actorUserId: user.userId,
      actorRole: user.roles[0],
      reason: dto.reason,
    });
  }

  @Delete('donors/:id/photo')
  @ApiOperation({ summary: 'Remove a donor profile photo with mandatory audit reason' })
  removeDonorPhoto(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminRejectDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.adminService.removeDonorPhotoByAdmin(
      id,
      dto.reason,
      user.userId,
      user.roles[0],
    );
  }

  // --- Tracking & Assignments Overview ---
  @Get('tracking')
  @ApiOperation({ summary: 'List all blood requests with tracking KPIs and timeline summaries' })
  listTrackingOverview(@Query() query: AdminTrackingQueryDto) {
    return this.adminService.listTrackingOverview(query);
  }

  @Get('tracking/:id')
  @ApiOperation({ summary: 'Get detailed tracking timeline, donor assignments, and confirmations' })
  getTrackingDetail(@Param('id', ParseUUIDPipe) id: string) {
    return this.adminService.getBloodRequestDetails(id);
  }

  @Get('donor-assignments')
  @ApiOperation({ summary: 'List all donor assignments and responses across requests' })
  listDonorAssignments(@Query() query: AdminAssignmentsQueryDto) {
    return this.adminService.listDonorAssignments(query);
  }

  // --- Blood Requests Management ---
  @Get('blood-requests')
  @ApiOperation({ summary: 'List all blood requests for admin review' })
  listBloodRequests(@Query() query: AdminRequestsQueryDto) {
    return this.adminService.listBloodRequests(query);
  }

  @Get('blood-requests/:id')
  @ApiOperation({ summary: 'Get full blood request details and status history' })
  getBloodRequest(@Param('id', ParseUUIDPipe) id: string) {
    return this.adminService.getBloodRequestDetails(id);
  }

  @Get('blood-requests/:id/eligible-donors')
  @ApiOperation({
    summary:
      'Searchable, paginated eligible donors for assignment dropdown (APPROVED, AVAILABLE, same blood group, excluding active assignments)',
  })
  getEligibleDonorsDropdown(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('areaScope') areaScope?: string,
  ) {
    return this.adminService.getEligibleDonorsDropdown(id, {
      search,
      page: page ? Math.max(1, Number(page) || 1) : 1,
      limit: limit ? Math.min(50, Math.max(1, Number(limit) || 15)) : 15,
      areaScope,
    });
  }

  @Get('blood-requests/:id/matching-donors')
  @ApiOperation({ summary: 'List approved donors filtered by blood group and sorted by nearest area' })
  getMatchingDonors(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('search') search?: string,
    @Query('onlyAvailable') onlyAvailable?: string,
    @Query('areaScope') areaScope?: string,
  ) {
    return this.adminService.getMatchingDonorsForRequest(id, {
      search,
      onlyAvailable: onlyAvailable === 'true',
      areaScope,
    });
  }

  @Post('blood-requests/:id/assign-donor')
  @ApiOperation({ summary: 'Assign a matching donor to a blood request and notify the donor' })
  assignDonor(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminAssignDonorDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.adminService.assignDonorToRequest(
      id,
      dto,
      user.userId,
      user.roles[0],
    );
  }

  @Post('blood-requests/:id/assignments')
  @ApiOperation({ summary: 'Assign one or more matching donors to a blood request' })
  assignMultipleDonors(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminAssignDonorsDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.adminService.assignDonorsToRequest(
      id,
      dto,
      user.userId,
      user.roles[0],
    );
  }

  @Patch('blood-requests/:id/assignments/:assignmentId')
  @ApiOperation({ summary: 'Replace, remove, or mark an assigned donor unavailable' })
  updateAssignment(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('assignmentId', ParseUUIDPipe) assignmentId: string,
    @Body() dto: AdminUpdateAssignmentDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.adminService.updateDonorAssignment(
      id,
      assignmentId,
      dto,
      user.userId,
      user.roles[0],
    );
  }

  @Post('blood-requests/:id/confirm-receipt')
  @ApiOperation({ summary: 'Admin confirms blood receipt and records verified donation' })
  confirmReceipt(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminConfirmBloodReceiptDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.adminService.confirmBloodReceipt(
      id,
      dto,
      user.userId,
      user.roles[0],
    );
  }

  @Post('blood-requests/:id/approve')
  @ApiOperation({ summary: 'Approve a blood request (alias for verify/publish with optional donor)' })
  approveRequest(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminDecisionDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.adminService.transitionBloodRequestStatus({
      requestId: id,
      newStatus: BloodRequestStatus.VERIFIED,
      actorUserId: user.userId,
      actorRole: user.roles[0],
      reason: dto.reason,
      assignedDonorId: dto.assignedDonorId,
    });
  }

  @Patch('blood-requests/:id/tracking-stage')
  @ApiOperation({ summary: 'Update blood request tracking stage from admin portal' })
  updateTrackingStage(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminUpdateTrackingStageDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.adminService.updateRequestTrackingStage(
      id,
      dto,
      user.userId,
      user.roles[0],
    );
  }

  @Post('blood-requests/:id/verify')
  @ApiOperation({ summary: 'Mark a blood request as VERIFIED' })
  verifyRequest(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminDecisionDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.adminService.transitionBloodRequestStatus({
      requestId: id,
      newStatus: BloodRequestStatus.VERIFIED,
      actorUserId: user.userId,
      actorRole: user.roles[0],
      reason: dto.reason,
      assignedDonorId: dto.assignedDonorId,
    });
  }

  @Post('blood-requests/:id/publish')
  @ApiOperation({ summary: 'Verify and publish a blood request publicly' })
  publishRequest(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminDecisionDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.adminService.transitionBloodRequestStatus({
      requestId: id,
      newStatus: BloodRequestStatus.PUBLISHED,
      actorUserId: user.userId,
      actorRole: user.roles[0],
      reason: dto.reason,
      assignedDonorId: dto.assignedDonorId,
    });
  }

  @Post('blood-requests/:id/fulfill')
  @ApiOperation({ summary: 'Mark a blood request as FULFILLED' })
  fulfillRequest(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminDecisionDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.adminService.transitionBloodRequestStatus({
      requestId: id,
      newStatus: BloodRequestStatus.FULFILLED,
      actorUserId: user.userId,
      actorRole: user.roles[0],
      reason: dto.reason,
      assignedDonorId: dto.assignedDonorId,
    });
  }

  @Post('blood-requests/:id/reject')
  @ApiOperation({ summary: 'Reject a blood request with reason' })
  rejectRequest(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminRejectDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.adminService.transitionBloodRequestStatus({
      requestId: id,
      newStatus: BloodRequestStatus.REJECTED,
      actorUserId: user.userId,
      actorRole: user.roles[0],
      reason: dto.reason,
    });
  }

  @Post('blood-requests/:id/cancel')
  @ApiOperation({ summary: 'Cancel a blood request' })
  cancelRequest(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminDecisionDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.adminService.transitionBloodRequestStatus({
      requestId: id,
      newStatus: BloodRequestStatus.CANCELLED,
      actorUserId: user.userId,
      actorRole: user.roles[0],
      reason: dto.reason,
    });
  }

  @Post('blood-requests/:id/expire')
  @ApiOperation({ summary: 'Mark a blood request as EXPIRED' })
  expireRequest(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminDecisionDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.adminService.transitionBloodRequestStatus({
      requestId: id,
      newStatus: BloodRequestStatus.EXPIRED,
      actorUserId: user.userId,
      actorRole: user.roles[0],
      reason: dto.reason,
    });
  }

  // --- Donations ---
  @Get('donations')
  @ApiOperation({ summary: 'List recorded donations' })
  listDonations(@Query() query: PaginationQueryDto) {
    return this.donationsService.listDonations({
      page: query.page ?? 1,
      limit: query.limit ?? 15,
    });
  }

  @Post('donations')
  @ApiOperation({ summary: 'Record a verified blood donation transactionally' })
  recordDonation(
    @Body() dto: AdminRecordDonationDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.donationsService.recordDonation(dto, user.userId);
  }

  @Patch('donations/:id')
  @ApiOperation({ summary: 'Correct a donation record with mandatory reason and audit log' })
  correctDonation(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminCorrectDonationDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.donationsService.correctDonation(id, dto, user.userId);
  }

  // --- Campaigns ---
  @Get('campaigns')
  @ApiOperation({ summary: 'List all campaigns (including unpublished)' })
  listCampaigns(@Query() query: PaginationQueryDto) {
    return this.campaignsService.listAdminCampaigns(
      query.page ?? 1,
      query.limit ?? 20,
    );
  }

  @Post('campaigns')
  @ApiOperation({ summary: 'Create a blood donation campaign' })
  createCampaign(
    @Body() dto: AdminUpsertCampaignDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.campaignsService.createCampaign(dto, user.userId);
  }

  @Put('campaigns/:id')
  @ApiOperation({ summary: 'Update a blood donation campaign' })
  updateCampaign(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: Partial<AdminUpsertCampaignDto>,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.campaignsService.updateCampaign(id, dto, user.userId);
  }

  // --- Locations ---
  @Get('locations')
  @ApiOperation({ summary: 'Search and manage administrative locations' })
  listLocations(
    @Query('type') type?: LocationType,
    @Query('parentId') parentId?: string,
    @Query('search') search?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.locationsService.adminList({
      type,
      parentId,
      search,
      page: Math.max(1, Number(page) || 1),
      limit: Math.min(50, Math.max(1, Number(limit) || 20)),
    });
  }

  @Post('locations')
  @Roles(RoleName.SUPER_ADMIN)
  @ApiOperation({ summary: 'Create a new administrative location (SUPER_ADMIN)' })
  createLocation(
    @Body() dto: CreateLocationDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.locationsService.createLocation(dto, user.userId);
  }

  @Put('locations/:id')
  @Roles(RoleName.SUPER_ADMIN)
  @ApiOperation({ summary: 'Update an administrative location (SUPER_ADMIN)' })
  updateLocation(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateLocationDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.locationsService.updateLocation(id, dto, user.userId);
  }

  // --- FAQs & Website Contents ---
  @Get('faqs')
  @ApiOperation({ summary: 'List all FAQs including drafts' })
  listFaqs() {
    return this.contentService.listFaqs(true);
  }

  @Post('faqs')
  @ApiOperation({ summary: 'Create an FAQ entry' })
  createFaq(
    @Body() dto: AdminUpsertFaqDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.contentService.createFaq(dto, user.userId);
  }

  @Put('faqs/:id')
  @ApiOperation({ summary: 'Update an FAQ entry' })
  updateFaq(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: Partial<AdminUpsertFaqDto>,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.contentService.updateFaq(id, dto, user.userId);
  }

  @Delete('faqs/:id')
  @ApiOperation({ summary: 'Delete an FAQ entry' })
  deleteFaq(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.contentService.deleteFaq(id, user.userId);
  }

  @Get('contents')
  @ApiOperation({ summary: 'List all CMS website content blocks' })
  listContents() {
    return this.contentService.listAllContents();
  }

  @Put('contents/:key')
  @ApiOperation({ summary: 'Update a CMS website content block' })
  upsertContent(
    @Param('key') key: string,
    @Body() dto: AdminUpdateContentDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.contentService.upsertContent(
      key,
      {
        ...dto,
        metadataJson: dto.metadataJson as Prisma.InputJsonValue | undefined,
      },
      user.userId,
    );
  }

  // --- Admin Self Profile & Admin Users ---
  @Get('profile')
  @ApiOperation({ summary: 'Get current logged-in admin profile' })
  getOwnAdminProfile(@CurrentUser() user: AuthenticatedUser) {
    return this.usersService.getOwnProfile(user.userId);
  }

  @Put('profile')
  @ApiOperation({ summary: 'Update current logged-in admin profile' })
  updateOwnAdminProfile(
    @Body() dto: AdminUpdateSelfProfileDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.usersService.updateOwnProfile(user.userId, dto);
  }

  @Get('users')
  @Roles(RoleName.SUPER_ADMIN)
  @ApiOperation({ summary: 'List admin accounts (SUPER_ADMIN only)' })
  listAdminUsers(@Query() query: PaginationQueryDto) {
    return this.usersService.listAdminUsers(query.page ?? 1, query.limit ?? 20);
  }

  @Post('users')
  @Roles(RoleName.SUPER_ADMIN)
  @ApiOperation({ summary: 'Create an admin user (SUPER_ADMIN only)' })
  createAdminUser(
    @Body() dto: AdminCreateUserDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.usersService.createAdminUser(dto, user.userId);
  }

  @Patch('users/:id')
  @Roles(RoleName.SUPER_ADMIN)
  @ApiOperation({ summary: 'Edit an admin user account (SUPER_ADMIN only)' })
  updateAdminUser(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminUpdateUserDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.usersService.updateAdminUser(id, dto, user.userId);
  }

  @Patch('users/:id/status')
  @Roles(RoleName.SUPER_ADMIN)
  @ApiOperation({ summary: 'Activate or deactivate an admin user (SUPER_ADMIN only)' })
  updateAdminUserStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminUpdateUserStatusDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.usersService.updateAdminStatus(id, dto.isActive, user.userId);
  }

  // --- Reports ---
  @Get('reports/donors')
  @ApiOperation({ summary: 'Get donor analytics report' })
  getDonorReport() {
    return this.reportsService.getDonorReport();
  }

  @Get('reports/requests')
  @ApiOperation({ summary: 'Get blood request analytics report' })
  getRequestReport() {
    return this.reportsService.getRequestReport();
  }

  @Get('reports/donors-detailed')
  @ApiOperation({ summary: 'Get detailed donors list report with filter support' })
  getDetailedDonorsReport(@Query() query: AdminReportQueryDto) {
    return this.reportsService.getDetailedDonorReport(query);
  }

  @Get('reports/receivers')
  @ApiOperation({ summary: 'Get blood receivers / requests report' })
  getReceiversReport(@Query() query: AdminReportQueryDto) {
    return this.reportsService.getReceiversReport(query);
  }

  @Get('reports/donations')
  @ApiOperation({ summary: 'Get verified donations ledger report' })
  getDonationsLedgerReport(@Query() query: AdminReportQueryDto) {
    return this.reportsService.getDonationsLedgerReport(query);
  }

  @Get('reports/operations')
  @ApiOperation({ summary: 'Get operational summaries, notification delivery stats, and audit activity' })
  getOperationsReport(@Query() query: AdminReportQueryDto) {
    return this.reportsService.getOperationsReport(query);
  }

  @Get('reports/supply-demand')
  @ApiOperation({ summary: 'Get blood group supply vs demand gap report' })
  getSupplyDemandReport() {
    return this.reportsService.getSupplyDemandReport();
  }

  @Get('reports/eligibility-forecast')
  @ApiOperation({ summary: 'Get donor 120-day cooldown & eligibility forecast report' })
  getEligibilityForecastReport() {
    return this.reportsService.getEligibilityForecastReport();
  }

  @Get('reports/export')
  @ApiOperation({ summary: 'Download CSV or Excel (.xlsx) report for all filtered rows' })
  async exportReport(
    @Query() query: AdminReportQueryDto,
    @CurrentUser() user: AuthenticatedUser,
    @Res() res: Response,
  ) {
    const type = query.type || 'donors-detailed';
    const format = query.format === 'xlsx' ? 'xlsx' : 'csv';
    const { filename, contentType, buffer } = await this.reportsService.exportReport(
      type,
      format,
      query,
      user.userId,
    );
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  }

  // --- System Settings ---
  @Get('settings')
  @ApiOperation({ summary: 'Get all system settings' })
  getSettings() {
    return this.reportsService.getSystemSettings(false);
  }

  @Put('settings/:key')
  @Roles(RoleName.SUPER_ADMIN, RoleName.ADMIN)
  @ApiOperation({ summary: 'Update a system setting (e.g., admin_notification_email)' })
  updateSetting(
    @Param('key') key: string,
    @Body() dto: AdminUpdateSettingDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.reportsService.updateSystemSetting(
      key,
      dto.valueJson as Prisma.InputJsonValue,
      user.userId,
    );
  }

  // --- Audit Logs ---
  @Get('audit-logs')
  @ApiOperation({ summary: 'Query immutable audit logs' })
  getAuditLogs(@Query() query: AdminAuditQueryDto) {
    return this.auditService.queryLogs({
      page: query.page ?? 1,
      limit: query.limit ?? 20,
      action: query.action,
      entityType: query.entityType,
      actorUserId: query.actorUserId,
    });
  }
}
