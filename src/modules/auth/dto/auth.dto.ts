import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { OtpPurpose } from '@prisma/client';
import {
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class RequestOtpDto {
  @ApiProperty({ example: '01712345678' })
  @IsString()
  @Length(10, 20)
  phone!: string;

  @ApiPropertyOptional({ enum: OtpPurpose, default: OtpPurpose.DONOR_LOGIN })
  @IsOptional()
  @IsEnum(OtpPurpose)
  purpose?: OtpPurpose = OtpPurpose.DONOR_LOGIN;
}

export class VerifyOtpDto {
  @ApiProperty({ example: '01712345678' })
  @IsString()
  @Length(10, 20)
  phone!: string;

  @ApiProperty({ example: '482910' })
  @IsString()
  @Matches(/^\d{6}$/, { message: 'OTP must be a 6-digit code' })
  code!: string;

  @ApiPropertyOptional({ enum: OtpPurpose, default: OtpPurpose.DONOR_LOGIN })
  @IsOptional()
  @IsEnum(OtpPurpose)
  purpose?: OtpPurpose = OtpPurpose.DONOR_LOGIN;
}

export class AdminLoginDto {
  @ApiProperty({ example: 'admin@nurnagarbloodbank.local' })
  @IsEmail()
  email!: string;

  @ApiProperty()
  @IsString()
  @MinLength(8)
  password!: string;
}

export class DonorLoginDto {
  @ApiProperty({ example: '01711000101 or rahim.nurnagar@nurnagarbloodbank.org' })
  @IsString()
  @MinLength(3)
  @MaxLength(160)
  identifier!: string;

  @ApiProperty({ example: 'Donor@2026' })
  @IsString()
  @MinLength(6)
  @MaxLength(120)
  password!: string;
}

export class RefreshTokenDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  refreshToken?: string;
}

export class ChangePasswordDto {
  @ApiProperty({ example: 'Donor@2026' })
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  currentPassword!: string;

  @ApiProperty({ example: 'NewStrongPass@2026' })
  @IsString()
  @MinLength(6)
  @MaxLength(120)
  newPassword!: string;

  @ApiProperty({ example: 'NewStrongPass@2026' })
  @IsString()
  @MinLength(6)
  @MaxLength(120)
  confirmPassword!: string;
}
