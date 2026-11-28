import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  BloodRequestTrackingStage,
  DonorAvailabilityStatus,
  Gender,
} from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEmail,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/utils/pagination.dto';
import { VALID_WEEKDAYS } from '../../../common/utils/donor-availability.util';

export class SearchDonorsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  bloodGroupId?: string;

  @ApiPropertyOptional({ example: 'O+' })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  bloodGroupCode?: string;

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

  @ApiPropertyOptional({ enum: DonorAvailabilityStatus })
  @IsOptional()
  @IsEnum(DonorAvailabilityStatus)
  availabilityStatus?: DonorAvailabilityStatus;

  @ApiPropertyOptional({ description: 'Optional preferred upazila ID for relevance sorting' })
  @IsOptional()
  @IsUUID()
  preferredUpazilaId?: string;

  @ApiPropertyOptional({ description: 'Optional target needed date (YYYY-MM-DD) to check donor schedule availability' })
  @IsOptional()
  @IsDateString()
  neededDate?: string;

  @ApiPropertyOptional({ description: 'Filter strictly to donors available on the target/today date' })
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  onlyAvailableOnDate?: boolean;
}

export class RegisterDonorDto {
  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  fullName!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  displayName?: string;

  @ApiProperty({ example: '01712345678' })
  @IsString()
  @MinLength(10)
  @MaxLength(20)
  phone!: string;

  @ApiPropertyOptional({ example: 'donor@example.com' })
  @IsOptional()
  @IsEmail()
  @MaxLength(150)
  email?: string;

  @ApiPropertyOptional({ example: 'Donor@2026' })
  @IsOptional()
  @IsString()
  @MinLength(6)
  @MaxLength(120)
  password?: string;

  @ApiPropertyOptional({ example: '01712345678' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  whatsappNumber?: string;

  @ApiProperty()
  @IsUUID()
  bloodGroupId!: string;

  @ApiProperty({ example: '1997-04-15' })
  @IsDateString()
  dateOfBirth!: string;

  @ApiPropertyOptional({ enum: Gender })
  @IsOptional()
  @IsEnum(Gender)
  gender?: Gender;

  @ApiProperty()
  @IsUUID()
  divisionId!: string;

  @ApiProperty()
  @IsUUID()
  districtId!: string;

  @ApiProperty()
  @IsUUID()
  upazilaId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  unionId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(150)
  localArea?: string;

  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(300)
  addressLine!: string;

  @ApiPropertyOptional({ example: '2026-01-15' })
  @IsOptional()
  @IsDateString()
  lastDonationDate?: string;

  @ApiPropertyOptional({ enum: DonorAvailabilityStatus, default: DonorAvailabilityStatus.AVAILABLE })
  @IsOptional()
  @IsEnum(DonorAvailabilityStatus)
  availabilityStatus?: DonorAvailabilityStatus;

  @ApiProperty()
  @Type(() => Boolean)
  @IsBoolean()
  sharePhonePublicly!: boolean;

  @ApiProperty()
  @Type(() => Boolean)
  @IsBoolean()
  shareWhatsappPublicly!: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  allowEmergencyNotifications?: boolean;

  @ApiProperty()
  @Type(() => Boolean)
  @IsBoolean()
  acceptedTerms!: boolean;

  @ApiPropertyOptional({ description: 'Optional resized base64 image data URL or HTTPS image URL' })
  @IsOptional()
  @IsString()
  @MaxLength(350000)
  photoUrl?: string;
}

export class UpdateDonorProfileDto {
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

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  correctionNote?: string;

  @ApiPropertyOptional({ description: 'Optional resized base64 image data URL or HTTPS image URL (empty string clears photo)' })
  @IsOptional()
  @IsString()
  @MaxLength(350000)
  photoUrl?: string;
}

export class UpdateDonorAvailabilityDto {
  @ApiProperty({ enum: DonorAvailabilityStatus })
  @IsEnum(DonorAvailabilityStatus)
  availabilityStatus!: DonorAvailabilityStatus;

  @ApiPropertyOptional({ enum: ['ALWAYS', 'WEEKDAYS', 'DATES'] })
  @IsOptional()
  @IsIn(['ALWAYS', 'WEEKDAYS', 'DATES'])
  availabilityMode?: 'ALWAYS' | 'WEEKDAYS' | 'DATES';

  @ApiPropertyOptional({ type: [String], example: ['FRI', 'SAT'] })
  @IsOptional()
  @IsArray()
  @IsIn([...VALID_WEEKDAYS], { each: true })
  availableWeekdays?: string[];

  @ApiPropertyOptional({ type: [String], example: ['2026-12-01', '2026-12-05'] })
  @IsOptional()
  @IsArray()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { each: true })
  availableDates?: string[];

  @ApiPropertyOptional({ example: '2026-12-01' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  availableFromDate?: string;

  @ApiPropertyOptional({ example: '2026-12-31' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  availableToDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  availabilityNote?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;
}

export class DonorAssignedRequestStageDto {
  @ApiProperty({
    enum: BloodRequestTrackingStage,
    description:
      'Donor-controlled stages: DONOR_ACCEPTED, DONOR_DECLINED, DONOR_ON_THE_WAY, DONOR_UNAVAILABLE',
  })
  @IsEnum(BloodRequestTrackingStage)
  trackingStage!: BloodRequestTrackingStage;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;

  @ApiPropertyOptional({ minimum: 1, maximum: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10)
  units?: number;
}

export class DonorAssignmentResponseDto {
  @ApiProperty({
    enum: ['ACCEPT', 'DECLINE', 'ON_THE_WAY', 'UNAVAILABLE'],
  })
  @IsIn(['ACCEPT', 'DECLINE', 'ON_THE_WAY', 'UNAVAILABLE'])
  action!: 'ACCEPT' | 'DECLINE' | 'ON_THE_WAY' | 'UNAVAILABLE';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class UpdateDonorConsentDto {
  @ApiProperty()
  @Type(() => Boolean)
  @IsBoolean()
  sharePhonePublicly!: boolean;

  @ApiProperty()
  @Type(() => Boolean)
  @IsBoolean()
  shareWhatsappPublicly!: boolean;

  @ApiProperty()
  @Type(() => Boolean)
  @IsBoolean()
  allowEmergencyNotifications!: boolean;
}
