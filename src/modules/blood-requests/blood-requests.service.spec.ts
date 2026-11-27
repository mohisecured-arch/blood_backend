import { BadRequestException } from '@nestjs/common';
import { BloodRequestStatus, RoleName, UrgencyLevel } from '@prisma/client';
import { BloodRequestsService } from './blood-requests.service';
import { AdminService } from '../admin/admin.service';

describe('BloodRequestsService & AdminService workflows', () => {
  it('creates public blood request as PENDING with unique NBB request number', async () => {
    const prisma: any = {
      $transaction: jest.fn((fn: any) => fn(prisma)),
      bloodGroup: { findUnique: jest.fn().mockResolvedValue({ id: 'bg-1', isActive: true, code: 'O+' }) },
      systemSetting: { findUnique: jest.fn().mockResolvedValue({ valueJson: { hours: 72 } }) },
      bloodRequest: {
        create: jest.fn().mockImplementation(({ data }: any) => ({
          id: 'req-1',
          ...data,
        })),
      },
      bloodRequestStatusHistory: { create: jest.fn() },
    };
    const locationsService = { validateLocationHierarchy: jest.fn().mockResolvedValue(undefined) };
    const auditService = { log: jest.fn().mockResolvedValue(undefined) };

    const service = new BloodRequestsService(
      prisma,
      locationsService as any,
      auditService as any,
    );

    const created = await service.createRequest(
      {
        patientName: 'Patient A',
        contactPersonName: 'Attendant B',
        contactPhone: '01712345678',
        bloodGroupId: 'bg-1',
        unitsNeeded: 2,
        hospitalName: 'Shyamnagar Health Complex',
        divisionId: 'div-1',
        districtId: 'dist-1',
        upazilaId: 'upz-1',
        requiredAt: new Date(Date.now() + 3600_000).toISOString(),
        urgencyLevel: UrgencyLevel.URGENT,
        publicationConsent: true,
        contactSharingConsent: true,
      },
      {},
    );

    expect(created.status).toBe(BloodRequestStatus.PENDING);
    expect(created.requestNumber).toMatch(/^NBB-\d{8}-[A-F0-9]{6}$/);
  });

  it('prevents publishing a blood request without publicationConsent', async () => {
    const prisma: any = {
      bloodRequest: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'req-1',
          publicationConsent: false,
          status: BloodRequestStatus.PENDING,
        }),
      },
    };
    const adminService = new AdminService(
      prisma,
      { log: jest.fn() } as any,
      { enqueueNotification: jest.fn() } as any,
    );

    await expect(
      adminService.transitionBloodRequestStatus({
        requestId: 'req-1',
        newStatus: BloodRequestStatus.PUBLISHED,
        actorUserId: 'admin-1',
        actorRole: RoleName.ADMIN,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('expires stale requests and writes BloodRequestStatusHistory', async () => {
    const prisma: any = {
      $transaction: jest.fn((fn: any) => fn(prisma)),
      bloodRequest: {
        findMany: jest.fn().mockResolvedValue([
          { id: 'req-1', status: BloodRequestStatus.PUBLISHED },
        ]),
        update: jest.fn(),
      },
      bloodRequestStatusHistory: { create: jest.fn() },
    };

    const service = new BloodRequestsService(
      prisma,
      {} as any,
      { log: jest.fn() } as any,
    );

    const count = await service.expireStaleRequests();
    expect(count).toBe(1);
    expect(prisma.bloodRequest.update).toHaveBeenCalledWith({
      where: { id: 'req-1' },
      data: { status: BloodRequestStatus.EXPIRED },
    });
    expect(prisma.bloodRequestStatusHistory.create).toHaveBeenCalled();
  });
});
