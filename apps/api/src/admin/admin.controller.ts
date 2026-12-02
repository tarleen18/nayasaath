import { Body, Controller, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { VerificationType } from '@prisma/client';
import { AdminService } from './admin.service';
import { AdminLoginDto, ReviewDto, SafetyReportQueueQueryDto, UpdateSafetyReportStatusDto, VerificationQueueQueryDto } from './admin.dto';
import { AdminAuthGuard } from './admin-auth.guard';
import { VerificationReviewerGuard } from './verification-reviewer.guard';
import { SafetyModeratorGuard } from './safety-moderator.guard';
import { AuthRateLimitGuard } from '../auth/auth-rate-limit.guard';

@Controller('admin')
export class AdminController {
  constructor(private readonly service: AdminService) {}
  @Post('auth/login') @UseGuards(AuthRateLimitGuard) login(@Body() body: AdminLoginDto) { return this.service.login(body.email, body.password); }
  @Get('verification-queue') @UseGuards(AdminAuthGuard, VerificationReviewerGuard)
  queue(@Query() query: VerificationQueueQueryDto) { return this.service.queue(query.type); }
  @Get('verification-cases/:id') @UseGuards(AdminAuthGuard, VerificationReviewerGuard)
  detail(@Param('id') id: string) { return this.service.detail(id); }
  @Post('verification-cases/:id/review') @UseGuards(AdminAuthGuard, VerificationReviewerGuard)
  review(@Param('id') id: string, @Req() req: any, @Body() body: ReviewDto) { return this.service.review(id, req.admin.id, body.status, body.reason); }
  @Get('safety-reports') @UseGuards(AdminAuthGuard, SafetyModeratorGuard)
  safetyReports(@Query() query: SafetyReportQueueQueryDto) { return this.service.safetyReportQueue(query.status); }
  @Patch('safety-reports/:id/status') @UseGuards(AdminAuthGuard, SafetyModeratorGuard)
  updateSafetyReportStatus(@Param('id') id: string, @Req() req: any, @Body() body: UpdateSafetyReportStatusDto) {
    return this.service.updateSafetyReportStatus(id, req.admin.id, body.status, body.note);
  }
}
