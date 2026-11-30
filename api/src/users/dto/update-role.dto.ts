import { IsIn } from 'class-validator';
import { Role } from '@prisma/client';

export class UpdateRoleDto {
  @IsIn([Role.CUSTOMER, Role.WORKER], {
    message: 'role must be either CUSTOMER or WORKER',
  })
  role: 'CUSTOMER' | 'WORKER';
}
