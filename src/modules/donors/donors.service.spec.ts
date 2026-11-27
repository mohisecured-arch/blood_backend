import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import {
  DonorApprovalStatus,
  DonorAvailabilityStatus,
  RoleName,
} from '@prisma/client';
import { DonorsService } from './donors.service';

describe('DonorsService', () => {
  const createMocks = () => {
    const prisma: any = {
      $transaction: jest.fn((arg: any) =>
        typeof arg === 'function' ? arg(prisma) : Promise.all(arg),
      ),
      donor: {
        findMany: jest.fn(),
        count: jest.fn(),
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      appUser: {
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      bloodGroup: { findUnique: jest.fn() },
      role: { findUniqueOrThrow: jest.fn() },
      donorConsent: { create: jest.fn(), updateMany: jest.fn() },
      donorStatusHistory: { create: jest.fn() },
    };
    const locationsService = {
      validateLocationHierarchy: jest.fn().mockResolvedValue(undefined),
    };
    const auditService = { log: jest.fn().mockResolvedValue(undefined) };
    const notificationsService = {
      enqueueNotification: jest.fn().mockResolvedValue(undefined),
    };

    const service = new DonorsService(
      prisma,
      locationsService as any,
      auditService as any,
      notificationsService as any,
    );
    return { service, prisma, auditService };
  };

  it('never exposes phone numbers in public search and only queries APPROVED non-deleted donors', async () => {
    const { service, prisma } = createMocks();
    prisma.donor.findMany.mockResolvedValue([
      {
        id: 'd1',
        displayName: 'Tariqul',
        availabilityStatus: DonorAvailabilityStatus.AVAILABLE,
        lastDonationDate: null,
        totalDonationsCount: 2,
        upazilaId: 'upz-1',
        districtId: 'dist-1',
        localArea: 'Nurnagar',
        bloodGroup: { id: 'bg-1', code: 'O+', nameEn: 'O+', nameBn: 'O+' },
        division: { id: 'div-1', nameEn: 'Khulna', nameBn: 'খুলনা' },
        district: { id: 'dist-1', nameEn: 'Satkhira', nameBn: 'সাতক্ষীরা' },
        upazila: { id: 'upz-1', nameEn: 'Shyamnagar', nameBn: 'শ্যামনগর' },
        union: null,
        consents: [{ sharePhonePublicly: false, shareWhatsappPublicly: true }],
      },
    ]);
    prisma.donor.count.mockResolvedValue(1);

    const res = await service.searchPublicDonors({ page: 1, limit: 10 });
    expect(prisma.donor.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          approvalStatus: DonorApprovalStatus.APPROVED,
          isDeleted: false,
        }),
      }),
    );
    expect(JSON.stringify(res.items[0])).not.toContain('+880');
    expect(res.items[0].contactPermissions).toEqual({
      allowCall: false,
      allowWhatsApp: true,
    });
  });

  it('returns contact actions ONLY when donor explicitly consented', async () => {
    const { service, prisma } = createMocks();
    prisma.donor.findFirst.mockResolvedValue({
      id: 'd1',
      displayName: 'Donor One',
      phoneE164: '+8801711111111',
      whatsappE164: '+8801711111111',
      availabilityStatus: DonorAvailabilityStatus.AVAILABLE,
      lastDonationDate: null,
      totalDonationsCount: 0,
      localArea: 'Nurnagar',
      createdAt: new Date(),
      bloodGroup: { id: 'bg-1', code: 'A+', nameEn: 'A+', nameBn: 'A+' },
      division: { id: 'div-1', nameEn: 'Khulna', nameBn: 'খুলনা' },
      district: { id: 'dist-1', nameEn: 'Satkhira', nameBn: 'সাতক্ষীরা' },
      upazila: { id: 'upz-1', nameEn: 'Shyamnagar', nameBn: 'শ্যামনগর' },
      union: null,
      consents: [{ sharePhonePublicly: false, shareWhatsappPublicly: false }],
    });

    const withoutConsent = await service.getPublicDonorById('d1');
    expect(withoutConsent.contactActions.phoneNumber).toBeNull();
    expect(withoutConsent.contactActions.telUrl).toBeNull();
    expect(withoutConsent.contactActions.whatsappUrl).toBeNull();
  });

  it('blocks duplicate donor registration with normalized phone numbers', async () => {
    const { service, prisma } = createMocks();
    prisma.bloodGroup.findUnique.mockResolvedValue({ id: 'bg-1', isActive: true, code: 'O+' });
    prisma.donor.findUnique.mockResolvedValue({ id: 'existing-donor' });
    prisma.appUser.findUnique.mockResolvedValue(null);

    await expect(
      service.registerDonor(
        {
          fullName: 'Test User',
          phone: '01712345678',
          bloodGroupId: 'bg-1',
          dateOfBirth: '1995-01-01',
          divisionId: 'div-1',
          districtId: 'dist-1',
          upazilaId: 'upz-1',
          addressLine: 'Nurnagar, Shyamnagar',
          sharePhonePublicly: true,
          shareWhatsappPublicly: true,
          acceptedTerms: true,
        },
        {},
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('rejects underage donor registration (< 18 years)', async () => {
    const { service } = createMocks();
    const recentDob = new Date(Date.now() - 15 * 365 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);

    await expect(
      service.registerDonor(
        {
          fullName: 'Young User',
          phone: '01712345678',
          bloodGroupId: 'bg-1',
          dateOfBirth: recentDob,
          divisionId: 'div-1',
          districtId: 'dist-1',
          upazilaId: 'upz-1',
          addressLine: 'Nurnagar',
          sharePhonePublicly: false,
          shareWhatsappPublicly: false,
          acceptedTerms: true,
        },
        {},
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('registers new donor in PENDING state transactionally', async () => {
    const { service, prisma, auditService } = createMocks();
    prisma.bloodGroup.findUnique.mockResolvedValue({ id: 'bg-1', isActive: true, code: 'O+' });
    prisma.donor.findUnique.mockResolvedValue(null);
    prisma.appUser.findUnique.mockResolvedValue(null);
    prisma.role.findUniqueOrThrow.mockResolvedValue({ id: 'role-donor', name: RoleName.DONOR });
    prisma.appUser.create.mockResolvedValue({ id: 'u1' });
    prisma.donor.create.mockResolvedValue({
      id: 'd1',
      displayName: 'Rahim',
      approvalStatus: DonorApprovalStatus.PENDING,
    });

    const result = await service.registerDonor(
      {
        fullName: 'Md. Rahim',
        phone: '01712345678',
        bloodGroupId: 'bg-1',
        dateOfBirth: '1996-03-10',
        divisionId: 'div-1',
        districtId: 'dist-1',
        upazilaId: 'upz-1',
        addressLine: 'Nurnagar Bazar, Shyamnagar',
        sharePhonePublicly: false,
        shareWhatsappPublicly: true,
        acceptedTerms: true,
      },
      {},
    );

    expect(result.approvalStatus).toBe(DonorApprovalStatus.PENDING);
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'DONOR_REGISTERED' }),
      prisma,
    );
  });

  it('prevents non-existent or horizontal profile access', async () => {
    const { service, prisma } = createMocks();
    prisma.donor.findFirst.mockResolvedValue(null);
    await expect(service.getOwnProfile('other-user-id')).rejects.toThrow(
      NotFoundException,
    );
  });
});
