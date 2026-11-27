"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const common_1 = require("@nestjs/common");
const core_1 = require("@nestjs/core");
const client_1 = require("@prisma/client");
const roles_guard_1 = require("./roles.guard");
describe('RolesGuard', () => {
    let reflector;
    let guard;
    beforeEach(() => {
        reflector = new core_1.Reflector();
        guard = new roles_guard_1.RolesGuard(reflector);
    });
    function mockContext(roles) {
        return {
            getHandler: () => ({}),
            getClass: () => ({}),
            switchToHttp: () => ({
                getRequest: () => ({
                    user: roles ? { userId: 'u1', roles } : undefined,
                }),
            }),
        };
    }
    it('allows access when no @Roles metadata is set', () => {
        jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(undefined);
        expect(guard.canActivate(mockContext())).toBe(true);
    });
    it('allows access when user possesses required role', () => {
        jest
            .spyOn(reflector, 'getAllAndOverride')
            .mockReturnValue([client_1.RoleName.ADMIN, client_1.RoleName.SUPER_ADMIN]);
        expect(guard.canActivate(mockContext([client_1.RoleName.ADMIN]))).toBe(true);
    });
    it('blocks DONOR from accessing ADMIN endpoints (privilege escalation prevention)', () => {
        jest
            .spyOn(reflector, 'getAllAndOverride')
            .mockReturnValue([client_1.RoleName.ADMIN, client_1.RoleName.SUPER_ADMIN]);
        expect(() => guard.canActivate(mockContext([client_1.RoleName.DONOR]))).toThrow(common_1.ForbiddenException);
    });
    it('blocks ADMIN from accessing SUPER_ADMIN-only endpoints', () => {
        jest
            .spyOn(reflector, 'getAllAndOverride')
            .mockReturnValue([client_1.RoleName.SUPER_ADMIN]);
        expect(() => guard.canActivate(mockContext([client_1.RoleName.ADMIN]))).toThrow(common_1.ForbiddenException);
    });
});
//# sourceMappingURL=roles.guard.spec.js.map