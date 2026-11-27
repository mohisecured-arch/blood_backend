import { BadRequestException } from '@nestjs/common';
import { DonorApprovalStatus, RoleName } from '@prisma/client';
import { AdminService } from './admin.service';

describe('AdminService', () => {
  it('approves pending donor, writes DonorStatusHistory and AuditLog transactionally, and notifies donor', async () => {
    const prisma: any = {
      $transaction: jest.fn((fn: any) => fn(prisma)),
      donor: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'd1',
          userId: 'u1',
          displayName: 'Rahim',
          approvalStatus: DonorApprovalStatus.PENDING,
          isDeleted: false,
          pendingCorrectionNote: 'Check',
        }),
        update: jest.fn().mockResolvedValue({
          id: 'd1',
          approvalStatus: DonorApprovalStatus.APPROVED,
        }),
      },
      donorStatusHistory: { create: jest.fn() },
    };
    const auditService = { log: jest.fn().mockResolvedValue(undefined) };
    const notificationsService = {
      enqueueNotification: jest.fn().mockResolvedValue(undefined),
    };

    const service = new AdminService(
      prisma,
      auditService as any,
      notificationsService as any,
    );

    const updated = await service.transitionDonorStatus({
      donorId: 'd1',
      newStatus: DonorApprovalStatus.APPROVED,
      actorUserId: 'admin-1',
      actorRole: RoleName.ADMIN,
      reason: 'Verified via phone call',
    });

    expect(updated.approvalStatus).toBe(DonorApprovalStatus.APPROVED);
    expect(prisma.donorStatusHistory.create).toHaveBeenCalled();
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'DONOR_APPROVED', entityId: 'd1' }),
      prisma,
    );
    expect(notificationsService.enqueueNotification).toHaveBeenCalledWith(
      expect.objectContaining({ templateKey: 'DONOR_APPROVED' }),
    );
  });

  it('requires a reason when rejecting a donor', async () => {
    const prisma: any = {
      donor: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'd1',
          isDeleted: false,
          approvalStatus: DonorApprovalStatus.PENDING,
        }),
      },
    };
    const service = new AdminService(
      prisma,
      { log: jest.fn() } as any,
      { enqueueNotification: jest.fn() } as any,
    );

    await expect(
      service.transitionDonorStatus({
        donorId: 'd1',
        newStatus: DonorApprovalStatus.REJECTED,
        actorUserId: 'admin-1',
        actorRole: RoleName.ADMIN,
        reason: '   ',
      }),
    ).rejects.toThrow(BadRequestException);
  });
});
