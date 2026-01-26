import { JsonArray } from '@prisma/client/runtime/client';

export interface RoleData {
  name: string;
  nickName: string;
  menuConfig: JsonArray;
}

export const DEFAULT_ROLES: RoleData[] = [
  {
    name: 'superadmin',
    nickName: 'Super Admin',
    menuConfig: [
      {
        name: 'User Management',
        path: '/users',
        permissions: ['write', 'read'],
        icon: 'users',
      },
    ],
  },
];
