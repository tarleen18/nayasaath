import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';

@Injectable()
export class SafetyModeratorGuard implements CanActivate {
  canActivate(context: ExecutionContext) {
    const role = context.switchToHttp().getRequest().admin?.role;
    if (!['SUPER_ADMIN', 'SUPPORT', 'MODERATOR'].includes(role)) {
      throw new ForbiddenException('Safety report review permission required.');
    }
    return true;
  }
}
