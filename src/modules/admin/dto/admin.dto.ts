import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  BloodRequestStatus,
  BloodRequestTrackingStage,
  CampaignStatus,
  DonorApprovalStatus,
  DonorAssignmentStatus,
  DonorAvailabilityStatus,
  Gender,
  RoleName,
  UrgencyLevel,
} from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEmail,
  IsEnum,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/utils/pagination.dto';

export class AdminDonorsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: DonorApprovalStatus })
  @IsOptional()
  @IsEnum(DonorApprovalStatus)
  approvalStatus?: DonorApprovalStatus;

  @ApiPropertyOptional({ enum: DonorAvailabilityStatus })
  @IsOptional()
  @IsEnum(DonorAvailabilityStatus)
  availabilityStatus?: DonorAvailabilityStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  bloodGroupId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  districtId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  upazilaId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;
}

export class AdminDecisionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;

  @ApiPropertyOptional({ description: 'Optional donor ID matched and selected during approval/dispatch' })
  @IsOptional()
  @IsUUID()
  assignedDonorId?: string;
}

export class AdminUpdateDonorDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  fullName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  displayName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20)
  whatsappNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  bloodGroupId?: string;

  @ApiPropertyOptional({ enum: Gender })
  @IsOptional()
  @IsEnum(Gender)
  gender?: Gender;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  dateOfBirth?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  divisionId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  districtId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  upazilaId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  unionId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(150)
  localArea?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  addressLine?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  lastDonationDate?: string;

  @ApiPropertyOptional({ enum: DonorAvailabilityStatus })
  @IsOptional()
  @IsEnum(DonorAvailabilityStatus)
  availabilityStatus?: DonorAvailabilityStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(350000)
  photoUrl?: string;
}

export class AdminRejectDto {
  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason!: string;
}

export class AdminRequestsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: BloodRequestStatus })
  @IsOptional()
  @IsEnum(BloodRequestStatus)
  status?: BloodRequestStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  bloodGroupId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;
}

export class AdminRecordDonationDto {
  @ApiProperty()
  @IsUUID()
  donorId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  bloodRequestId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  locationUpazilaId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  hospitalName?: string;

  @ApiProperty()
  @IsDateString()
  donationDate!: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10)
  units?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  markRequestFulfilled?: boolean;
}

export class AdminUpsertCampaignDto {
  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  slug!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  titleBn!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  titleEn!: string;

  @ApiProperty()
  @IsString()
  @MaxLength(400)
  summaryBn!: string;

  @ApiProperty()
  @IsString()
  @MaxLength(400)
  summaryEn!: string;

  @ApiProperty()
  @IsString()
  descriptionBn!: string;

  @ApiProperty()
  @IsString()
  descriptionEn!: string;

  @ApiProperty()
  @IsString()
  @MaxLength(250)
  locationTextBn!: string;

  @ApiProperty()
  @IsString()
  @MaxLength(250)
  locationTextEn!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  upazilaId?: string;

  @ApiProperty()
  @IsDateString()
  startsAt!: string;

  @ApiProperty()
  @IsDateString()
  endsAt!: string;

  @ApiPropertyOptional({ enum: CampaignStatus })
  @IsOptional()
  @IsEnum(CampaignStatus)
  status?: CampaignStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  isPublished?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  imageUrl?: string;
}

export class AdminUpsertFaqDto {
  @ApiProperty()
  @IsString()
  @MaxLength(300)
  questionBn!: string;

  @ApiProperty()
  @IsString()
  @MaxLength(300)
  questionEn!: string;

  @ApiProperty()
  @IsString()
  answerBn!: string;

  @ApiProperty()
  @IsString()
  answerEn!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(60)
  category?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  sortOrder?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  isPublished?: boolean;
}

export class AdminUpdateContentDto {
  @ApiProperty()
  @IsString()
  @MaxLength(250)
  titleBn!: string;

  @ApiProperty()
  @IsString()
  @MaxLength(250)
  titleEn!: string;

  @ApiProperty()
  @IsString()
  bodyBn!: string;

  @ApiProperty()
  @IsString()
  bodyEn!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadataJson?: Record<string, unknown>;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  isPublished?: boolean;
}

export class AdminCreateUserDto {
  @ApiProperty()
  @IsEmail()
  email!: string;

  @ApiProperty()
  @IsString()
  @MinLength(10)
  @MaxLength(100)
  password!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  displayName!: string;

  @ApiProperty({ enum: [RoleName.ADMIN, RoleName.SUPER_ADMIN] })
  @IsEnum(RoleName)
  role!: RoleName;
}

export class AdminUpdateUserStatusDto {
  @ApiProperty()
  @Type(() => Boolean)
  @IsBoolean()
  isActive!: boolean;
}

export class AdminUpdateUserDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  displayName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;

  @ApiPropertyOptional({ enum: [RoleName.ADMIN, RoleName.SUPER_ADMIN] })
  @IsOptional()
  @IsEnum(RoleName)
  role?: RoleName;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(10)
  @MaxLength(100)
  password?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(350000)
  photoUrl?: string;
}

export class AdminUpdateSelfProfileDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  displayName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(5)
  preferredLocale?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(10)
  @MaxLength(100)
  password?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(350000)
  photoUrl?: string;
}

export class AdminUpdateSettingDto {
  @ApiProperty()
  @IsObject()
  valueJson!: Record<string, unknown>;
}

export class AdminAuditQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  action?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  entityType?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  actorUserId?: string;
}

export class AdminAssignDonorDto {
  @ApiProperty()
  @IsUUID()
  donorId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  publishIfPending?: boolean;
}

export class AdminUpdateTrackingStageDto {
  @ApiProperty({ enum: BloodRequestTrackingStage })
  @IsEnum(BloodRequestTrackingStage)
  trackingStage!: BloodRequestTrackingStage;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  assignedDonorId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;

  @ApiPropertyOptional({ minimum: 1, maximum: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10)
  units?: number;
}

export class AdminAssignDonorsDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMinSize(1)
  @IsUUID('4', { each: true })
  donorIds!: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  publishIfPending?: boolean;
}

export class AdminUpdateAssignmentDto {
  @ApiProperty({ enum: ['REPLACE', 'REMOVE', 'MARK_UNAVAILABLE'] })
  @IsIn(['REPLACE', 'REMOVE', 'MARK_UNAVAILABLE'])
  action!: 'REPLACE' | 'REMOVE' | 'MARK_UNAVAILABLE';

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  replacementDonorId?: string;

  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason!: string;
}

export class AdminConfirmBloodReceiptDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  assignmentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  donorId?: string;

  @ApiPropertyOptional({ minimum: 1, maximum: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10)
  units?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  recipientConsentGranted?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class AdminCorrectDonationDto {
  @ApiPropertyOptional({ minimum: 1, maximum: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10)
  units?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  hospitalName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  donationDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  verified?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  recipientConsentGranted?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;

  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  correctionReason!: string;
}

export class AdminTrackingQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: BloodRequestStatus })
  @IsOptional()
  @IsEnum(BloodRequestStatus)
  status?: BloodRequestStatus;

  @ApiPropertyOptional({ enum: BloodRequestTrackingStage })
  @IsOptional()
  @IsEnum(BloodRequestTrackingStage)
  trackingStage?: BloodRequestTrackingStage;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  bloodGroupId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;
}

export class AdminAssignmentsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: DonorAssignmentStatus })
  @IsOptional()
  @IsEnum(DonorAssignmentStatus)
  status?: DonorAssignmentStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;
}

export class AdminReportQueryDto {
  @ApiPropertyOptional({
    enum: [
      'donors',
      'donors-detailed',
      'receivers',
      'donations',
      'operations',
      'supply-demand',
      'eligibility-forecast',
    ],
  })
  @IsOptional()
  @IsString()
  type?: string;

  @ApiPropertyOptional({ enum: ['json', 'csv', 'xlsx'] })
  @IsOptional()
  @IsString()
  format?: string;

  @ApiPropertyOptional({ minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 500 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  limit?: number;

  @ApiPropertyOptional({ enum: ['daily', 'weekly', 'monthly', 'yearly'] })
  @IsOptional()
  @IsIn(['daily', 'weekly', 'monthly', 'yearly'])
  period?: 'daily' | 'weekly' | 'monthly' | 'yearly';

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  bloodGroupId?: string;

  @ApiPropertyOptional({ enum: DonorApprovalStatus })
  @IsOptional()
  @IsEnum(DonorApprovalStatus)
  approvalStatus?: DonorApprovalStatus;

  @ApiPropertyOptional({ enum: DonorAvailabilityStatus })
  @IsOptional()
  @IsEnum(DonorAvailabilityStatus)
  availabilityStatus?: DonorAvailabilityStatus;

  @ApiPropertyOptional({ enum: BloodRequestStatus })
  @IsOptional()
  @IsEnum(BloodRequestStatus)
  status?: BloodRequestStatus;

  @ApiPropertyOptional({ enum: BloodRequestTrackingStage })
  @IsOptional()
  @IsEnum(BloodRequestTrackingStage)
  trackingStage?: BloodRequestTrackingStage;

  @ApiPropertyOptional({ enum: UrgencyLevel })
  @IsOptional()
  @IsEnum(UrgencyLevel)
  urgencyLevel?: UrgencyLevel;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  divisionId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  districtId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  upazilaId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  unionId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(150)
  hospital?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  to?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;
}
