import { BadRequestException, ConflictException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { PrismaService } from '../prisma.service';
import { VerificationService } from '../verification/verification.service';
import { ReportStatus, VerificationStatus, VerificationType } from '@prisma/client';

@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService, private readonly jwt: JwtService, private readonly verification: VerificationService) {}
  async login(emailInput: string, password: string) {
    const admin = await this.prisma.adminUser.findUnique({ where: { email: emailInput.trim().toLowerCase() } });
    if (!admin?.active || !(await argon2.verify(admin.passwordHash, password))) throw new UnauthorizedException('Invalid admin credentials.');
    await this.prisma.$transaction([
      this.prisma.adminUser.update({ where: { id: admin.id }, data: { lastLoginAt: new Date() } }),
      this.prisma.auditLog.create({ data: { actorAdminId: admin.id, action: 'ADMIN_LOGIN', resourceType: 'AdminUser', resourceId: admin.id } }),
    ]);
    const accessToken = await this.jwt.signAsync({ sub: admin.id, email: admin.email, role: admin.role, typ: 'admin' }, { secret: process.env.JWT_ACCESS_SECRET, expiresIn: '15m' });
    return { accessToken, tokenType: 'Bearer', expiresIn: 900, admin: { id: admin.id, email: admin.email, role: admin.role } };
  }
  async queue(type?: VerificationType) {
    return this.prisma.verificationCase.findMany({ where: { ...(type ? { type } : {}), status: { in: ['PENDING', 'IN_REVIEW', 'NEEDS_INFORMATION'] } }, orderBy: { submittedAt: 'asc' }, take: 100,
      select: { id: true, type: true, status: true, claimedMaritalStatus: true, submittedAt: true, reviewerNotes: true, user: { select: { id: true, email: true, phoneE164: true, profile: { select: { displayName: true, maritalStatus: true } } } }, documents: { select: { id: true, kind: true, originalFilename: true, mimeType: true, fileSizeBytes: true, uploadedAt: true } } } });
  }
  async review(caseId: string, adminId: string, status: VerificationStatus, reason?: string) { const admin = await this.prisma.adminUser.findUnique({ where: { id: adminId }, select: { memberUserId: true } });
    return this.verification.reviewCase(caseId, adminId, status, reason, admin?.memberUserId ?? undefined); }
  async detail(caseId: string) {
    return this.prisma.verificationCase.findUnique({ where: { id: caseId }, select: { id: true, userId: true, type: true, status: true, claimedMaritalStatus: true, submittedAt: true, documents: { select: { id: true, kind: true, originalFilename: true, mimeType: true, fileSizeBytes: true, sha256: true, uploadedAt: true } }, events: { orderBy: { createdAt: 'asc' } } } });
  }

  async safetyReportQueue(status?: ReportStatus) {
    return this.prisma.report.findMany({
      where: status ? { status } : { status: { in: ['OPEN', 'TRIAGED', 'INVESTIGATING'] } },
      orderBy: { createdAt: 'asc' },
      take: 100,
      select: {
        id: true,
        category: true,
        description: true,
        status: true,
        assignedAdminId: true,
        createdAt: true,
        updatedAt: true,
        reporterId: true,
        reportedUserId: true,
      },
    });
  }

  async updateSafetyReportStatus(reportId: string, adminId: string, status: ReportStatus, note?: string) {
    const report = await this.prisma.report.findUnique({
      where: { id: reportId },
      select: { id: true, status: true, category: true },
    });
    if (!report) throw new NotFoundException('Safety report not found.');

    const allowedTransitions: Record<ReportStatus, ReportStatus[]> = {
      OPEN: ['TRIAGED', 'DISMISSED'],
      TRIAGED: ['INVESTIGATING', 'DISMISSED'],
      INVESTIGATING: ['ACTIONED', 'DISMISSED'],
      ACTIONED: [],
      DISMISSED: [],
    };
    if (!allowedTransitions[report.status].includes(status)) {
      throw new ConflictException(`A report cannot move from ${report.status} to ${status}.`);
    }
    const reviewNote = note?.trim();
    if (['ACTIONED', 'DISMISSED'].includes(status) && !reviewNote) {
      throw new BadRequestException('A review note is required to close a safety report.');
    }

    return this.prisma.$transaction(async (tx) => {
      const changed = await tx.report.updateMany({
        where: { id: report.id, status: report.status },
        data: { status, assignedAdminId: adminId },
      });
      if (changed.count !== 1) throw new ConflictException('This report was updated by another reviewer.');
      await tx.auditLog.create({
        data: {
          actorAdminId: adminId,
          action: 'SAFETY_REPORT_STATUS_CHANGED',
          resourceType: 'SAFETY_REPORT',
          resourceId: report.id,
          metadata: { from: report.status, to: status, category: report.category, ...(reviewNote ? { note: reviewNote } : {}) },
        },
      });
      return tx.report.findUniqueOrThrow({
        where: { id: report.id },
        select: { id: true, status: true, assignedAdminId: true, updatedAt: true },
      });
    });
  }
}
