import { ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

// Mock @nestjs/passport before importing JwtAuthGuard to avoid ESM transform issues in Jest
jest.mock('@nestjs/passport', () => ({
  AuthGuard: () =>
    class BaseAuthGuard {
      handleRequest(err: any, user: any, _info: any) {
        if (err || !user) {
          throw err || new UnauthorizedException('Authentication required. Missing or invalid Bearer token.');
        }
        return user;
      }
    },
}));

import { JwtAuthGuard } from './jwt-auth.guard';
import { RolesGuard } from './roles.guard';

describe('Auth Guards', () => {
  describe('JwtAuthGuard', () => {
    let guard: JwtAuthGuard;

    beforeEach(() => {
      guard = new JwtAuthGuard();
    });

    it('should throw UnauthorizedException when no user is attached to request', () => {
      expect(() => guard.handleRequest(null, null, null)).toThrow(UnauthorizedException);
    });

    it('should throw error when error is passed to handleRequest', () => {
      const err = new Error('Token expired');
      expect(() => guard.handleRequest(err, null, null)).toThrow(err);
    });

    it('should return user object when valid user is present', () => {
      const mockUser = { id: 'u1', email: 'test@seatsync.local', role: 'USER' };
      const result = guard.handleRequest(null, mockUser, null);
      expect(result).toBe(mockUser);
    });
  });

  describe('RolesGuard', () => {
    let guard: RolesGuard;
    let reflector: Reflector;

    beforeEach(() => {
      reflector = new Reflector();
      guard = new RolesGuard(reflector);
    });

    function createMockContext(user: any): ExecutionContext {
      return {
        getHandler: jest.fn(),
        getClass: jest.fn(),
        switchToHttp: () => ({
          getRequest: () => ({ user }),
        }),
      } as unknown as ExecutionContext;
    }

    it('should allow access if no roles are required on route', () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(null);
      const context = createMockContext({ id: 'u1', role: 'USER' });

      expect(guard.canActivate(context)).toBe(true);
    });

    it('should throw ForbiddenException if user has no role property', () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['ADMIN']);
      const context = createMockContext({});

      expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
    });

    it('should allow ADMIN access to ADMIN-only route', () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['ADMIN']);
      const context = createMockContext({ id: 'admin1', role: 'ADMIN' });

      expect(guard.canActivate(context)).toBe(true);
    });

    it('should deny USER access to ADMIN-only route (ForbiddenException)', () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['ADMIN']);
      const context = createMockContext({ id: 'user1', role: 'USER' });

      expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
    });

    it('should allow USER when CUSTOMER role is required (synonymous in domain)', () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['CUSTOMER']);
      const context = createMockContext({ id: 'user1', role: 'USER' });

      expect(guard.canActivate(context)).toBe(true);
    });

    it('should allow USER when USER role is required', () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['USER']);
      const context = createMockContext({ id: 'user1', role: 'USER' });

      expect(guard.canActivate(context)).toBe(true);
    });
  });
});
