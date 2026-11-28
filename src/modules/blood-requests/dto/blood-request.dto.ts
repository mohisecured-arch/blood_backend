import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { UrgencyLevel } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/utils/pagination.dto';

export class CreateBloodRequestDto {
  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  patientName!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  contactPersonName!: string;

  @ApiProperty({ example: '01712345678' })
  @IsString()
  @MinLength(10)
  @MaxLength(20)
  contactPhone!: string;

  @ApiPropertyOptional({ example: '01712345678' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  contactWhatsapp?: string;

  @ApiProperty()
  @IsUUID()
  bloodGroupId!: string;

  @ApiProperty({ minimum: 1, maximum: 20, default: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20)
  unitsNeeded!: number;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  hospitalName!: string;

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
  @MaxLength(300)
  addressDetails?: string;

  @ApiProperty()
  @IsDateString()
  requiredAt!: string;

  @ApiProperty({ enum: UrgencyLevel, default: UrgencyLevel.URGENT })
  @IsEnum(UrgencyLevel)
  urgencyLevel!: UrgencyLevel;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @ApiProperty()
  @Type(() => Boolean)
  @IsBoolean()
  publicationConsent!: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  contactSharingConsent?: boolean;
}

export class UrgentBloodRequestsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  bloodGroupId?: string;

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

  @ApiPropertyOptional({ enum: UrgencyLevel })
  @IsOptional()
  @IsEnum(UrgencyLevel)
  urgencyLevel?: UrgencyLevel;
}

export class TrackingRequestOtpDto {
  @ApiProperty({ example: '01712345678' })
  @IsString()
  @MinLength(10)
  @MaxLength(20)
  phone!: string;
}

export class TrackingVerifyOtpDto {
  @ApiProperty({ example: '01712345678' })
  @IsString()
  @MinLength(10)
  @MaxLength(20)
  phone!: string;

  @ApiProperty({ example: '123456' })
  @IsString()
  @MinLength(4)
  @MaxLength(10)
  code!: string;
}

export class ApplicantConfirmReceiptDto {
  @ApiPropertyOptional({ description: 'Private tracking token issued on submission' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  token?: string;

  @ApiPropertyOptional({ description: 'Signed OTP verification token' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  otpToken?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  recipientConsentForDonor?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;

  @ApiPropertyOptional({ minimum: 1, maximum: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10)
  units?: number;
}

export class ApplicantCancelRequestDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  token?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  otpToken?: string;

  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason!: string;
}
