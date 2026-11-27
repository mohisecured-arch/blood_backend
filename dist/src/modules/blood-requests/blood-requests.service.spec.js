"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const blood_requests_service_1 = require("./blood-requests.service");
const admin_service_1 = require("../admin/admin.service");
describe('BloodRequestsService & AdminService workflows', () => {
    it('creates public blood request as PENDING with unique NBB request number', async () => {
        const prisma = {
            $transaction: jest.fn((fn) => fn(prisma)),
            bloodGroup: { findUnique: jest.fn().mockResolvedValue({ id: 'bg-1', isActive: true, code: 'O+' }) },
            systemSetting: { findUnique: jest.fn().mockResolvedValue({ valueJson: { hours: 72 } }) },
            bloodRequest: {
                create: jest.fn().mockImplementation(({ data }) => ({
                    id: 'req-1',
                    ...data,
                })),
            },
            bloodRequestStatusHistory: { create: jest.fn() },
        };
        const locationsService = { validateLocationHierarchy: jest.fn().mockResolvedValue(undefined) };
        const auditService = { log: jest.fn().mockResolvedValue(undefined) };
        const service = new blood_requests_service_1.BloodRequestsService(prisma, locationsService, auditService);
        const created = await service.createRequest({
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
            urgencyLevel: client_1.UrgencyLevel.URGENT,
            publicationConsent: true,
            contactSharingConsent: true,
        }, {});
        expect(created.status).toBe(client_1.BloodRequestStatus.PENDING);
        expect(created.requestNumber).toMatch(/^NBB-\d{8}-[A-F0-9]{6}$/);
    });
    it('prevents publishing a blood request without publicationConsent', async () => {
        const prisma = {
            bloodRequest: {
                findUnique: jest.fn().mockResolvedValue({
                    id: 'req-1',
                    publicationConsent: false,
                    status: client_1.BloodRequestStatus.PENDING,
                }),
            },
        };
        const adminService = new admin_service_1.AdminService(prisma, { log: jest.fn() }, { enqueueNotification: jest.fn() });
        await expect(adminService.transitionBloodRequestStatus({
            requestId: 'req-1',
            newStatus: client_1.BloodRequestStatus.PUBLISHED,
            actorUserId: 'admin-1',
            actorRole: client_1.RoleName.ADMIN,
        })).rejects.toThrow(common_1.BadRequestException);
    });
    it('expires stale requests and writes BloodRequestStatusHistory', async () => {
        const prisma = {
            $transaction: jest.fn((fn) => fn(prisma)),
            bloodRequest: {
                findMany: jest.fn().mockResolvedValue([
                    { id: 'req-1', status: client_1.BloodRequestStatus.PUBLISHED },
                ]),
                update: jest.fn(),
            },
            bloodRequestStatusHistory: { create: jest.fn() },
        };
        const service = new blood_requests_service_1.BloodRequestsService(prisma, {}, { log: jest.fn() });
        const count = await service.expireStaleRequests();
        expect(count).toBe(1);
        expect(prisma.bloodRequest.update).toHaveBeenCalledWith({
            where: { id: 'req-1' },
            data: { status: client_1.BloodRequestStatus.EXPIRED },
        });
        expect(prisma.bloodRequestStatusHistory.create).toHaveBeenCalled();
    });
});
//# sourceMappingURL=blood-requests.service.spec.js.map