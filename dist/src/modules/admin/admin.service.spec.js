"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const admin_service_1 = require("./admin.service");
describe('AdminService', () => {
    it('approves pending donor, writes DonorStatusHistory and AuditLog transactionally, and notifies donor', async () => {
        const prisma = {
            $transaction: jest.fn((fn) => fn(prisma)),
            donor: {
                findUnique: jest.fn().mockResolvedValue({
                    id: 'd1',
                    userId: 'u1',
                    displayName: 'Rahim',
                    approvalStatus: client_1.DonorApprovalStatus.PENDING,
                    isDeleted: false,
                    pendingCorrectionNote: 'Check',
                }),
                update: jest.fn().mockResolvedValue({
                    id: 'd1',
                    approvalStatus: client_1.DonorApprovalStatus.APPROVED,
                }),
            },
            donorStatusHistory: { create: jest.fn() },
        };
        const auditService = { log: jest.fn().mockResolvedValue(undefined) };
        const notificationsService = {
            enqueueNotification: jest.fn().mockResolvedValue(undefined),
        };
        const service = new admin_service_1.AdminService(prisma, auditService, notificationsService);
        const updated = await service.transitionDonorStatus({
            donorId: 'd1',
            newStatus: client_1.DonorApprovalStatus.APPROVED,
            actorUserId: 'admin-1',
            actorRole: client_1.RoleName.ADMIN,
            reason: 'Verified via phone call',
        });
        expect(updated.approvalStatus).toBe(client_1.DonorApprovalStatus.APPROVED);
        expect(prisma.donorStatusHistory.create).toHaveBeenCalled();
        expect(auditService.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'DONOR_APPROVED', entityId: 'd1' }), prisma);
        expect(notificationsService.enqueueNotification).toHaveBeenCalledWith(expect.objectContaining({ templateKey: 'DONOR_APPROVED' }));
    });
    it('requires a reason when rejecting a donor', async () => {
        const prisma = {
            donor: {
                findUnique: jest.fn().mockResolvedValue({
                    id: 'd1',
                    isDeleted: false,
                    approvalStatus: client_1.DonorApprovalStatus.PENDING,
                }),
            },
        };
        const service = new admin_service_1.AdminService(prisma, { log: jest.fn() }, { enqueueNotification: jest.fn() });
        await expect(service.transitionDonorStatus({
            donorId: 'd1',
            newStatus: client_1.DonorApprovalStatus.REJECTED,
            actorUserId: 'admin-1',
            actorRole: client_1.RoleName.ADMIN,
            reason: '   ',
        })).rejects.toThrow(common_1.BadRequestException);
    });
});
//# sourceMappingURL=admin.service.spec.js.map