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

  it('filters eligible donors strictly by blood group, APPROVED, AVAILABLE, and active assignment exclusion', async () => {
    const prisma: any = {
      bloodRequest: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'req-1',
          bloodGroupId: 'bg-apos',
          bloodGroup: { id: 'bg-apos', code: 'A+' },
          divisionId: 'div-1',
          districtId: 'dist-1',
          upazilaId: 'upz-1',
          unionId: null,
          assignedDonorId: null,
        }),
      },
      donorAssignment: {
        findMany: jest.fn().mockResolvedValue([{ donorId: 'donor-already-assigned' }]),
      },
      donor: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'donor-ok',
            displayName: 'Karim',
            photoUrl: null,
            availabilityStatus: 'AVAILABLE',
            availabilityMode: 'ALWAYS',
            availableWeekdays: [],
            availableSpecificDates: [],
            unavailableDates: [],
            availableNote: null,
            lastDonationDate: null,
            upazilaId: 'upz-1',
            districtId: 'dist-1',
            divisionId: 'div-1',
            unionId: null,
            bloodGroup: { id: 'bg-apos', code: 'A+' },
            division: { nameEn: 'Khulna', nameBn: 'খুলনা' },
            district: { nameEn: 'Satkhira', nameBn: 'সাতক্ষীরা' },
            upazila: { nameEn: 'Shyamnagar', nameBn: 'শ্যামনগর' },
          },
        ]),
        count: jest.fn().mockResolvedValue(1),
      },
    };

    const service = new AdminService(
      prisma,
      { log: jest.fn() } as any,
      { enqueueNotification: jest.fn() } as any,
    );

    const result = await service.getEligibleDonorsDropdown('req-1', {
      search: 'Karim',
      page: 1,
      limit: 20,
    });

    expect(result.eligibleCount).toBe(1);
    expect(result.items).toHaveLength(1);
    expect(prisma.donor.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          bloodGroupId: 'bg-apos',
          approvalStatus: DonorApprovalStatus.APPROVED,
          availabilityStatus: 'AVAILABLE',
          isDeleted: false,
          id: { notIn: ['donor-already-assigned'] },
        }),
      }),
    );
  });

  it('requires moderation reason and writes AuditLog when an admin removes a donor photo', async () => {
    const prisma: any = {
      $transaction: jest.fn((fn: any) => fn(prisma)),
      donor: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'd1',
          userId: 'u1',
          isDeleted: false,
          photoUrl: '/api/v1/media/donors/d1/avatar.webp',
          photoStorageKey: 'donors/d1/avatar.webp',
        }),
        update: jest.fn().mockResolvedValue({ id: 'd1', photoUrl: null }),
      },
      appUser: {
        update: jest.fn().mockResolvedValue({ id: 'u1', photoUrl: null }),
      },
    };
    const auditService = { log: jest.fn().mockResolvedValue(undefined) };
    const storageService = { deleteStoredObject: jest.fn().mockResolvedValue(undefined) };

    const service = new AdminService(
      prisma,
      auditService as any,
      { enqueueNotification: jest.fn() } as any,
      undefined,
      undefined,
      storageService as any,
    );

    await expect(
      service.removeDonorPhotoByAdmin('d1', '  ', 'admin-1', RoleName.ADMIN),
    ).rejects.toThrow(BadRequestException);

    await service.removeDonorPhotoByAdmin(
      'd1',
      'Non-compliant image',
      'admin-1',
      RoleName.ADMIN,
    );
    expect(storageService.deleteStoredObject).toHaveBeenCalledWith('donors/d1/avatar.webp');
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'ADMIN_DONOR_PHOTO_REMOVED',
        entityId: 'd1',
      }),
      prisma,
    );
  });
});
