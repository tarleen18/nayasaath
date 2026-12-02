import { IsEmail, IsEnum, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { ReportStatus, VerificationStatus, VerificationType } from '@prisma/client';
export class AdminLoginDto { @IsEmail() email!: string; @IsString() @MinLength(1) password!: string; }
export class ReviewDto { @IsEnum(VerificationStatus) status!: VerificationStatus; @IsOptional() @IsString() reason?: string; }

export class VerificationQueueQueryDto { @IsOptional() @IsEnum(VerificationType) type?: VerificationType; }
export class SafetyReportQueueQueryDto { @IsOptional() @IsEnum(ReportStatus) status?: ReportStatus; }
export class UpdateSafetyReportStatusDto {
  @IsEnum(ReportStatus) status!: ReportStatus;
  @IsOptional() @IsString() @MaxLength(1000) note?: string;
}
