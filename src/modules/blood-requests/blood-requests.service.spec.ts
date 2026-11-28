import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import {
  BloodRequestStatus,
  BloodRequestTrackingStage,
  DonorApprovalStatus,
  DonorAssignmentStatus,
  DonorAvailabilityStatus,
  RoleName,
  UrgencyLevel,
} from '@prisma/client';
import { hashTrackingToken } from '../../common/utils/tracking.util';
import { BloodRequestsService } from './blood-requests.service';
import { AdminService } from '../admin/admin.service';
import { DonorsService } from '../donors/donors.service';
import { ReportsService } from '../reports/reports.service';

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
    const notificationsService = { enqueueNotification: jest.fn().mockResolvedValue(undefined) };

    const service = new BloodRequestsService(
      prisma,
      locationsService as any,
      auditService as any,
      notificationsService as any,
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
    expect(created.trackingStage).toBe(BloodRequestTrackingStage.APPLICATION_SUBMITTED);
    expect(created.requestNumber).toMatch(/^NBB-\d{4}-[A-F0-9]{6}$/);
    expect(created.trackingNumber).toBe(created.requestNumber);
    expect(created.trackingToken).toBeTruthy();
    expect(created.trackingUrl).toContain(`/track/${created.trackingNumber}`);
  });

  it('notifies configured admin email when blood request is submitted and exposes contact publicly', async () => {
    const prisma: any = {
      $transaction: jest.fn((fn: any) => fn(prisma)),
      bloodGroup: { findUnique: jest.fn().mockResolvedValue({ id: 'bg-1', isActive: true, code: 'A+' }) },
      systemSetting: {
        findUnique: jest.fn().mockImplementation(({ where }: any) => {
          if (where.key === 'admin_notification_email') {
            return Promise.resolve({ valueJson: { email: 'alerts@bloodbank.org', enabled: true } });
          }
          return Promise.resolve({ valueJson: { hours: 72 } });
        }),
      },
      location: {
        findMany: jest.fn().mockResolvedValue([
          { id: 'upz-1', nameEn: 'Shyamnagar' },
          { id: 'dist-1', nameEn: 'Satkhira' },
        ]),
      },
      bloodRequest: {
        create: jest.fn().mockImplementation(({ data }: any) => ({
          id: 'req-2',
          ...data,
        })),
        findFirst: jest.fn().mockResolvedValue({
          id: 'req-2',
          requestNumber: 'NBB-20261128-ABC123',
          patientName: 'Patient X',
          contactPersonName: 'Attendant Y',
          contactPhoneE164: '+8801712345678',
          contactWhatsappE164: null,
          unitsNeeded: 1,
          hospitalName: 'Satkhira Sadar',
          addressDetails: null,
          requiredAt: new Date(),
          expiresAt: new Date(Date.now() + 3600_000),
          urgencyLevel: UrgencyLevel.CRITICAL,
          description: null,
          status: BloodRequestStatus.PUBLISHED,
          contactSharingConsent: false,
          publishedAt: new Date(),
          createdAt: new Date(),
          bloodGroup: { id: 'bg-1', code: 'A+', nameEn: 'A+', nameBn: 'A+' },
          division: { id: 'div-1', nameEn: 'Khulna', nameBn: 'খুলনা' },
          district: { id: 'dist-1', nameEn: 'Satkhira', nameBn: 'সাতক্ষীরা' },
          upazila: { id: 'upz-1', nameEn: 'Shyamnagar', nameBn: 'শ্যামনগর' },
          union: null,
        }),
      },
      bloodRequestStatusHistory: { create: jest.fn() },
    };
    const notificationsService = { enqueueNotification: jest.fn().mockResolvedValue(undefined) };

    const service = new BloodRequestsService(
      prisma,
      { validateLocationHierarchy: jest.fn().mockResolvedValue(undefined) } as any,
      { log: jest.fn().mockResolvedValue(undefined) } as any,
      notificationsService as any,
    );

    await service.createRequest(
      {
        patientName: 'Patient X',
        contactPersonName: 'Attendant Y',
        contactPhone: '01712345678',
        bloodGroupId: 'bg-1',
        unitsNeeded: 1,
        hospitalName: 'Satkhira Sadar',
        divisionId: 'div-1',
        districtId: 'dist-1',
        upazilaId: 'upz-1',
        requiredAt: new Date(Date.now() + 3600_000).toISOString(),
        urgencyLevel: UrgencyLevel.CRITICAL,
        publicationConsent: true,
      },
      {},
    );

    expect(notificationsService.enqueueNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        recipientEmail: 'alerts@bloodbank.org',
        templateKey: 'ADMIN_NEW_BLOOD_REQUEST',
      }),
    );

    const publicView = await service.getPublicRequestById('req-2');
    expect(publicView.contactActions.phoneNumber).toBe('+8801712345678');
    expect(publicView.contactPermissions.allowContact).toBe(true);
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
      data: {
        status: BloodRequestStatus.EXPIRED,
        trackingStage: BloodRequestTrackingStage.APPLICATION_EXPIRED,
      },
    });
    expect(prisma.bloodRequestStatusHistory.create).toHaveBeenCalled();
  });

  it('tracks public blood request across 7 stages, hides private info without token, and reveals details with valid tracking token', async () => {
    const now = new Date();
    const rawToken = 'secret-tracking-token-123';
    const prisma: any = {
      bloodRequest: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'req-track-1',
          requestNumber: 'NBB-2026-TRACK1',
          patientName: 'Karim',
          contactPersonName: 'Rahim',
          contactPhoneE164: '+8801712345678',
          hospitalName: 'Shyamnagar Health Complex',
          addressDetails: 'Ward 3',
          description: 'Surgery',
          unitsNeeded: 1,
          urgencyLevel: UrgencyLevel.URGENT,
          requiredAt: now,
          expiresAt: new Date(now.getTime() + 72 * 3600_000),
          status: BloodRequestStatus.DONOR_CONTACTED,
          trackingStage: BloodRequestTrackingStage.DONOR_ON_THE_WAY,
          assignedDonorId: 'd1',
          verifiedAt: now,
          donorAssignedAt: now,
          donorNotifiedAt: now,
          donorAcceptedAt: now,
          donorOnTheWayAt: now,
          bloodReceivedAt: null,
          fulfilledAt: null,
          rejectionReason: null,
          donorResponseNote: 'Reaching in 20 mins',
          createdAt: now,
          tracking: {
            trackingNumber: 'NBB-2026-TRACK1',
            trackingTokenHash: hashTrackingToken(rawToken),
            trackingUrl: 'http://localhost:4200/track/NBB-2026-TRACK1',
            submittedAt: now,
            approvedAt: now,
            donorAssignedAt: now,
            donorNotifiedAt: now,
            donorAcceptedAt: now,
            donorOnTheWayAt: now,
            bloodReceivedAt: null,
          },
          bloodGroup: { id: 'bg-1', code: 'O+', nameEn: 'O+', nameBn: 'O+' },
          division: { id: 'div-1', nameEn: 'Khulna', nameBn: 'খুলনা' },
          district: { id: 'dist-1', nameEn: 'Satkhira', nameBn: 'সাতক্ষীরা' },
          upazila: { id: 'upz-1', nameEn: 'Shyamnagar', nameBn: 'শ্যামনগর' },
          union: null,
          assignments: [],
          confirmations: [],
          assignedDonor: {
            id: 'd1',
            displayName: 'Tariqul',
            photoUrl: null,
            gender: null,
            phoneE164: '+8801700000001',
            whatsappE164: '+8801700000001',
            availabilityStatus: DonorAvailabilityStatus.AVAILABLE,
            availabilityMode: 'ALWAYS',
            availableWeekdays: [],
            availableDates: [],
            availableFromDate: null,
            availableToDate: null,
            availabilityNote: null,
            localArea: 'Nurnagar',
            bloodGroup: { id: 'bg-1', code: 'O+' },
            upazila: { id: 'upz-1', nameEn: 'Shyamnagar', nameBn: 'শ্যামনগর' },
            district: { id: 'dist-1', nameEn: 'Satkhira', nameBn: 'সাতক্ষীরা' },
            consents: [{ sharePhonePublicly: false, shareWhatsappPublicly: false }],
          },
          statusHistory: [],
        }),
      },
    };

    const service = new BloodRequestsService(prisma, {} as any, {} as any);

    const publicView = await service.trackPublicRequest('nbb-2026-track1');
    expect(publicView.isVerified).toBe(false);
    expect(publicView.patientName).toBeNull();
    expect(publicView.contactPhoneE164).toBeNull();
    expect(publicView.assignedDonor?.phoneNumber).toBeNull();
    expect(publicView.steps).toHaveLength(7);
    expect(publicView.steps[5].completed).toBe(true); // DONOR_ON_THE_WAY
    expect(publicView.steps[6].completed).toBe(false); // BLOOD_RECEIVED

    const verifiedView = await service.trackPublicRequest('nbb-2026-track1', rawToken);
    expect(verifiedView.isVerified).toBe(true);
    expect(verifiedView.patientName).toBe('Karim');
    expect(verifiedView.assignedDonor?.phoneNumber).toBe('+8801700000001');
  });

  it('prevents donor from marking BLOOD_RECEIVED directly and blocks duplicate acceptance', async () => {
    const prisma: any = {
      $transaction: jest.fn((fn: any) => fn(prisma)),
      donor: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'd2',
          userId: 'u-d2',
          fullName: 'Donor Two',
          phoneE164: '+8801700000002',
          bloodGroupId: 'bg-1',
        }),
      },
      donorAssignment: {
        findFirst: jest
          .fn()
          .mockResolvedValueOnce({
            id: 'assign-2',
            bloodRequestId: 'req-1',
            donorId: 'd2',
            status: DonorAssignmentStatus.NOTIFIED,
            isActive: true,
          })
          .mockResolvedValueOnce({ id: 'assign-1' }), // competing accepted donor!
      },
      bloodRequest: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'req-1',
          requestNumber: 'NBB-2026-AAA111',
          bloodGroupId: 'bg-1',
          status: BloodRequestStatus.VERIFIED,
          trackingStage: BloodRequestTrackingStage.DONOR_NOTIFIED,
          bloodGroup: { code: 'O+' },
        }),
      },
    };

    const donorsService = new DonorsService(
      prisma,
      {} as any,
      { log: jest.fn().mockResolvedValue(undefined) } as any,
      { enqueueNotification: jest.fn().mockResolvedValue(undefined) } as any,
    );

    await expect(
      donorsService.updateAssignedRequestStage('u-d2', 'req-1', {
        trackingStage: BloodRequestTrackingStage.BLOOD_RECEIVED,
      }),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      donorsService.updateAssignedRequestStage('u-d2', 'req-1', {
        trackingStage: BloodRequestTrackingStage.DONOR_ACCEPTED,
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('allows verified applicant to confirm BLOOD_RECEIVED once and creates Donation + DonationConfirmation', async () => {
    const now = new Date();
    const rawToken = 'applicant-token-999';
    const prisma: any = {
      $transaction: jest.fn((fn: any) => fn(prisma)),
      bloodRequest: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'req-1',
          requestNumber: 'NBB-2026-AAA111',
          patientName: 'Patient Rahim',
          contactPersonName: 'Attendant',
          contactPhoneE164: '+8801712345678',
          bloodGroupId: 'bg-1',
          upazilaId: 'upz-1',
          hospitalName: 'Nurnagar Clinic',
          unitsNeeded: 1,
          assignedDonorId: 'd1',
          status: BloodRequestStatus.DONOR_CONTACTED,
          trackingStage: BloodRequestTrackingStage.DONOR_ON_THE_WAY,
          createdAt: now,
          tracking: {
            trackingNumber: 'NBB-2026-AAA111',
            trackingTokenHash: hashTrackingToken(rawToken),
            trackingUrl: 'http://localhost:4200/track/NBB-2026-AAA111',
          },
          assignments: [
            {
              id: 'assign-1',
              donorId: 'd1',
              status: DonorAssignmentStatus.ON_THE_WAY,
            },
          ],
          confirmations: [],
          statusHistory: [],
        }),
        update: jest.fn().mockResolvedValue({ id: 'req-1' }),
      },
      bloodRequestTracking: { upsert: jest.fn() },
      donorAssignment: { update: jest.fn() },
      donorAssignmentStatusHistory: { create: jest.fn() },
      bloodRequestStatusHistory: { create: jest.fn() },
      donation: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({ id: 'don-1' }),
      },
      donationConfirmation: { create: jest.fn().mockResolvedValue({ id: 'conf-1' }) },
      donor: {
        findUnique: jest.fn().mockResolvedValue({ id: 'd1', userId: 'u-d1', lastDonationDate: null }),
        update: jest.fn(),
      },
    };

    const service = new BloodRequestsService(
      prisma,
      {} as any,
      { log: jest.fn().mockResolvedValue(undefined) } as any,
      { enqueueNotification: jest.fn().mockResolvedValue(undefined) } as any,
    );

    const res = await service.confirmReceiptByApplicant(
      'NBB-2026-AAA111',
      { token: rawToken, recipientConsentForDonor: true, units: 1 },
      {},
    );

    expect(res.confirmed).toBe(true);
    expect(res.trackingStage).toBe(BloodRequestTrackingStage.BLOOD_RECEIVED);
    expect(prisma.donation.create).toHaveBeenCalled();
    expect(prisma.donationConfirmation.create).toHaveBeenCalled();
  });

  it('masks recipient name for donor receivers list when recipientConsentGranted is false', async () => {
    const prisma: any = {
      $transaction: jest.fn((ops: any) => Promise.all(ops)),
      donor: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'd1',
          userId: 'u-d1',
          fullName: 'Donor One',
          displayName: 'Donor One',
          photoUrl: null,
          gender: null,
          phoneE164: '+8801700000001',
          whatsappE164: null,
          availabilityStatus: DonorAvailabilityStatus.AVAILABLE,
          availabilityMode: 'ALWAYS',
          availableWeekdays: [],
          availableDates: [],
          availableFromDate: null,
          availableToDate: null,
          availabilityNote: null,
          lastDonationDate: null,
          totalDonationsCount: 1,
          bloodGroup: { id: 'bg-1', code: 'O+', nameEn: 'O+', nameBn: 'O+' },
          division: { id: 'div-1', nameEn: 'Khulna', nameBn: 'খুলনা' },
          district: { id: 'dist-1', nameEn: 'Satkhira', nameBn: 'সাতক্ষীরা' },
          upazila: { id: 'upz-1', nameEn: 'Shyamnagar', nameBn: 'শ্যামনগর' },
          union: null,
          localArea: null,
          addressLine: null,
        }),
      },
      donation: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'don-1',
            donorId: 'd1',
            bloodRequestId: 'req-1',
            assignmentId: 'assign-1',
            donationDate: new Date(),
            units: 1,
            hospitalName: 'Nurnagar Clinic',
            notes: null,
            verified: true,
            recipientConsentGranted: false,
            bloodGroup: { code: 'O+', nameEn: 'O+', nameBn: 'O+' },
            locationUpazila: { nameEn: 'Shyamnagar', nameBn: 'শ্যামনগর' },
            confirmation: {
              confirmedByRole: 'APPLICANT',
              confirmationMethod: 'APPLICANT_TOKEN',
              confirmedAt: new Date(),
              recipientConsentGranted: false,
            },
            bloodRequest: {
              id: 'req-1',
              requestNumber: 'NBB-2026-AAA111',
              patientName: 'Secret Patient Name',
              hospitalName: 'Nurnagar Clinic',
              unitsNeeded: 1,
              trackingStage: BloodRequestTrackingStage.BLOOD_RECEIVED,
              status: BloodRequestStatus.FULFILLED,
              bloodReceivedAt: new Date(),
              upazila: { nameEn: 'Shyamnagar', nameBn: 'শ্যামনগর' },
              district: { nameEn: 'Satkhira', nameBn: 'সাতক্ষীরা' },
            },
          },
        ]),
        count: jest.fn().mockResolvedValue(1),
      },
    };

    const donorsService = new DonorsService(
      prisma,
      {} as any,
      { log: jest.fn() } as any,
      { enqueueNotification: jest.fn() } as any,
    );

    const out = await donorsService.getOwnReceivers('u-d1');
    expect(out.receivers).toHaveLength(1);
    expect(out.receivers[0].recipientName).toBeNull();
    expect(out.receivers[0].patientName).toBeNull();
    expect(out.receivers[0].recipientConsentGranted).toBe(false);
    expect(out.receivers[0].trackingReference).toBe('NBB-2026-AAA111');
  });

  it('assigns nearest matching donor and notifies donor via AdminService', async () => {
    const prisma: any = {
      $transaction: jest.fn((fn: any) => fn(prisma)),
      bloodRequest: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'req-1',
          requestNumber: 'NBB-20261128-XYZ999',
          bloodGroupId: 'bg-1',
          divisionId: 'div-1',
          districtId: 'dist-1',
          upazilaId: 'upz-1',
          unionId: 'uni-1',
          hospitalName: 'Nurnagar Hospital',
          addressDetails: null,
          requiredAt: new Date(),
          unitsNeeded: 1,
          publicationConsent: true,
          status: BloodRequestStatus.PENDING,
          trackingStage: BloodRequestTrackingStage.APPLICATION_SUBMITTED,
          bloodGroup: { code: 'O+' },
          upazila: { nameBn: 'শ্যামনগর' },
          district: { nameBn: 'সাতক্ষীরা' },
        }),
        update: jest.fn().mockResolvedValue({
          id: 'req-1',
          assignedDonorId: 'd-near',
          trackingStage: BloodRequestTrackingStage.DONOR_NOTIFIED,
        }),
      },
      donor: {
        findMany: jest.fn().mockImplementation(({ where }: any = {}) => {
          const all = [
            {
              id: 'd-far',
              userId: 'u-far',
              fullName: 'Far Donor',
              displayName: 'Far',
              phoneE164: '+8801700000002',
              availabilityStatus: DonorAvailabilityStatus.AVAILABLE,
              availabilityMode: 'ALWAYS',
              availableWeekdays: [],
              availableDates: [],
              availableFromDate: null,
              availableToDate: null,
              availabilityNote: null,
              lastDonationDate: null,
              totalDonationsCount: 5,
              divisionId: 'div-1',
              districtId: 'dist-2',
              upazilaId: 'upz-2',
              unionId: null,
              localArea: null,
              bloodGroupId: 'bg-1',
              bloodGroup: { id: 'bg-1', code: 'O+' },
              district: { id: 'dist-2', nameEn: 'Khulna', nameBn: 'খুলনা' },
              upazila: { id: 'upz-2', nameEn: 'Dumuria', nameBn: 'ডুমুরিয়া' },
              union: null,
            },
            {
              id: 'd-near',
              userId: 'u-near',
              fullName: 'Near Donor',
              displayName: 'Near',
              phoneE164: '+8801700000001',
              availabilityStatus: DonorAvailabilityStatus.AVAILABLE,
              availabilityMode: 'ALWAYS',
              availableWeekdays: [],
              availableDates: [],
              availableFromDate: null,
              availableToDate: null,
              availabilityNote: null,
              lastDonationDate: null,
              totalDonationsCount: 1,
              divisionId: 'div-1',
              districtId: 'dist-1',
              upazilaId: 'upz-1',
              unionId: 'uni-1',
              localArea: 'Nurnagar',
              bloodGroupId: 'bg-1',
              bloodGroup: { id: 'bg-1', code: 'O+' },
              district: { id: 'dist-1', nameEn: 'Satkhira', nameBn: 'সাতক্ষীরা' },
              upazila: { id: 'upz-1', nameEn: 'Shyamnagar', nameBn: 'শ্যামনগর' },
              union: { id: 'uni-1', nameEn: 'Nurnagar', nameBn: 'নুরনগর' },
            },
          ];
          if (where?.id?.in) {
            return Promise.resolve(all.filter((d) => where.id.in.includes(d.id)));
          }
          return Promise.resolve(all);
        }),
        findFirst: jest.fn().mockResolvedValue({
          id: 'd-near',
          userId: 'u-near',
          fullName: 'Near Donor',
          displayName: 'Near',
          phoneE164: '+8801700000001',
          bloodGroupId: 'bg-1',
          approvalStatus: DonorApprovalStatus.APPROVED,
        }),
      },
      bloodRequestStatusHistory: { create: jest.fn() },
    };

    const notificationsService = { enqueueNotification: jest.fn().mockResolvedValue(undefined) };
    const adminService = new AdminService(
      prisma,
      { log: jest.fn().mockResolvedValue(undefined) } as any,
      notificationsService as any,
    );

    const matched = await adminService.getMatchingDonorsForRequest('req-1');
    expect(matched[0].id).toBe('d-near');
    expect(matched[0].matchTier).toBe('EXACT_UNION');

    const assigned = await adminService.assignDonorToRequest(
      'req-1',
      { donorId: 'd-near', publishIfPending: true },
      'admin-1',
      RoleName.ADMIN,
    );
    expect(assigned.trackingStage).toBe(BloodRequestTrackingStage.DONOR_NOTIFIED);
    expect(notificationsService.enqueueNotification).toHaveBeenCalledWith(
      expect.objectContaining({ templateKey: 'DONOR_ASSIGNED_TO_REQUEST' }),
    );
  });

  it('exports UTF-8 BOM CSV and XLSX workbook reports for donors', async () => {
    const prisma: any = {
      donor: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'd1',
            fullName: 'Tariqul Islam',
            displayName: 'Tariqul',
            phoneE164: '+8801700000001',
            whatsappE164: null,
            gender: null,
            localArea: 'Nurnagar',
            addressLine: 'Nurnagar Bazar',
            approvalStatus: DonorApprovalStatus.APPROVED,
            availabilityStatus: DonorAvailabilityStatus.AVAILABLE,
            availabilityMode: 'ALWAYS',
            availableWeekdays: [],
            availableDates: [],
            availableFromDate: null,
            availableToDate: null,
            availabilityNote: null,
            lastDonationDate: null,
            totalDonationsCount: 3,
            createdAt: new Date('2026-11-28T00:00:00Z'),
            bloodGroup: { id: 'bg-1', code: 'O+', nameEn: 'O+', nameBn: 'O+' },
            division: { id: 'div-1', nameEn: 'Khulna', nameBn: 'খুলনা' },
            district: { id: 'dist-1', nameEn: 'Satkhira', nameBn: 'সাতক্ষীরা' },
            upazila: { id: 'upz-1', nameEn: 'Shyamnagar', nameBn: 'শ্যামনগর' },
            union: null,
          },
        ]),
        count: jest.fn().mockResolvedValue(1),
        groupBy: jest.fn().mockResolvedValue([]),
      },
      bloodGroup: {
        findMany: jest.fn().mockResolvedValue([{ id: 'bg-1', code: 'O+' }]),
      },
      bloodRequest: {
        findMany: jest.fn().mockResolvedValue([]),
      },
    };

    const reports = new ReportsService(prisma, { log: jest.fn() } as any);
    const { filename, csv } = await reports.exportReportCsv('donors-detailed', {});
    expect(filename).toMatch(/^nbb-donors-report-/);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('Tariqul Islam');

    const xlsx = await reports.exportReport('donors-detailed', 'xlsx', {});
    expect(xlsx.filename).toMatch(/\.xlsx$/);
    expect(xlsx.buffer.byteLength).toBeGreaterThan(1000);
  });

  it('filters eligible donors strictly (APPROVED, AVAILABLE, matching blood group, excluding already assigned) and blocks duplicate assignments', async () => {
    const prisma: any = {
      $transaction: jest.fn((fn: any) => fn(prisma)),
      bloodRequest: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'req-elig-1',
          requestNumber: 'NBB-2026-ELIG1',
          bloodGroupId: 'bg-oplus',
          divisionId: 'div-1',
          districtId: 'dist-1',
          upazilaId: 'upz-1',
          unionId: null,
          hospitalName: 'Hospital',
          addressDetails: null,
          requiredAt: new Date(Date.now() + 3600_000),
          assignedDonorId: null,
          status: BloodRequestStatus.VERIFIED,
          bloodGroup: { code: 'O+' },
        }),
      },
      donorAssignment: {
        findMany: jest.fn().mockResolvedValue([{ donorId: 'd-already' }]),
        findFirst: jest.fn().mockResolvedValue({ id: 'assign-existing' }),
      },
      donor: {
        count: jest.fn().mockResolvedValue(1),
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'd-elig',
            userId: 'u-elig',
            fullName: 'Eligible Donor',
            displayName: 'Eligible Donor',
            phoneE164: '+8801711111111',
            photoUrl: null,
            gender: null,
            availabilityStatus: DonorAvailabilityStatus.AVAILABLE,
            availabilityMode: 'ALWAYS',
            availableWeekdays: [],
            availableDates: [],
            availableFromDate: null,
            availableToDate: null,
            availabilityNote: null,
            lastDonationDate: null,
            totalDonationsCount: 2,
            localArea: 'Nurnagar',
            divisionId: 'div-1',
            districtId: 'dist-1',
            upazilaId: 'upz-1',
            unionId: null,
            bloodGroupId: 'bg-oplus',
            approvalStatus: DonorApprovalStatus.APPROVED,
            bloodGroup: { id: 'bg-oplus', code: 'O+' },
            district: { id: 'dist-1', nameEn: 'Satkhira', nameBn: 'সাতক্ষীরা' },
            upazila: { id: 'upz-1', nameEn: 'Shyamnagar', nameBn: 'শ্যামনগর' },
            union: null,
          },
        ]),
      },
    };

    const adminService = new AdminService(
      prisma,
      { log: jest.fn() } as any,
      { enqueueNotification: jest.fn() } as any,
    );

    const dropdown = await adminService.getEligibleDonorsDropdown('req-elig-1', {
      search: 'Eligible',
      page: 1,
      limit: 10,
    });

    expect(dropdown.eligibleCount).toBe(1);
    expect(dropdown.bloodGroupCode).toBe('O+');
    expect(dropdown.items[0].photoUrl).toBeNull();
    expect(prisma.donor.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          bloodGroupId: 'bg-oplus',
          approvalStatus: DonorApprovalStatus.APPROVED,
          availabilityStatus: DonorAvailabilityStatus.AVAILABLE,
          id: { notIn: ['d-already'] },
        }),
      }),
    );

    await expect(
      adminService.assignDonorsToRequest(
        'req-elig-1',
        { donorIds: ['d-elig'] },
        'admin-1',
        RoleName.ADMIN,
      ),
    ).rejects.toThrow(ConflictException);
  });
});
