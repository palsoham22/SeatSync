import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../decorators/roles.decorator';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<string[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const { user } = context.switchToHttp().getRequest();
    if (!user || !user.role) {
      throw new ForbiddenException('Access denied. No user role assigned.');
    }

    // Normalize roles: CUSTOMER and USER are equivalent in the domain model
    const normalizedUserRole = user.role.toUpperCase();
    const hasRole = requiredRoles.some((role) => {
      const upperRole = role.toUpperCase();
      if (upperRole === 'CUSTOMER' && normalizedUserRole === 'USER') return true;
      if (upperRole === 'USER' && normalizedUserRole === 'USER') return true;
      if (upperRole === 'ADMIN' && normalizedUserRole === 'ADMIN') return true;
      return normalizedUserRole === upperRole;
    });

    if (!hasRole) {
      throw new ForbiddenException(
        `Access denied. Requires one of the following roles: [${requiredRoles.join(', ')}]`,
      );
    }

    return true;
  }
}
