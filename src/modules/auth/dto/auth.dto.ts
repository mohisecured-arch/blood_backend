import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { OtpPurpose } from '@prisma/client';
import {
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  Length,
  Matches,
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

export class RefreshTokenDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  refreshToken?: string;
}
