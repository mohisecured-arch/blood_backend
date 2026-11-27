import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RoleName } from '@prisma/client';
import { RolesGuard } from './roles.guard';

describe('RolesGuard', () => {
  let reflector: Reflector;
  let guard: RolesGuard;

  beforeEach(() => {
    reflector = new Reflector();
    guard = new RolesGuard(reflector);
  });

  function mockContext(roles?: RoleName[]): ExecutionContext {
    return {
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({
          user: roles ? { userId: 'u1', roles } : undefined,
        }),
      }),
    } as unknown as ExecutionContext;
  }

  it('allows access when no @Roles metadata is set', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(undefined);
    expect(guard.canActivate(mockContext())).toBe(true);
  });

  it('allows access when user possesses required role', () => {
    jest
      .spyOn(reflector, 'getAllAndOverride')
      .mockReturnValue([RoleName.ADMIN, RoleName.SUPER_ADMIN]);
    expect(guard.canActivate(mockContext([RoleName.ADMIN]))).toBe(true);
  });

  it('blocks DONOR from accessing ADMIN endpoints (privilege escalation prevention)', () => {
    jest
      .spyOn(reflector, 'getAllAndOverride')
      .mockReturnValue([RoleName.ADMIN, RoleName.SUPER_ADMIN]);
    expect(() => guard.canActivate(mockContext([RoleName.DONOR]))).toThrow(
      ForbiddenException,
    );
  });

  it('blocks ADMIN from accessing SUPER_ADMIN-only endpoints', () => {
    jest
      .spyOn(reflector, 'getAllAndOverride')
      .mockReturnValue([RoleName.SUPER_ADMIN]);
    expect(() => guard.canActivate(mockContext([RoleName.ADMIN]))).toThrow(
      ForbiddenException,
    );
  });
});
