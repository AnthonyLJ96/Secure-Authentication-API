export interface RoleData {
  name: string;
  nickName: string;
  menuConfig: string;
}

export const DEFAULT_ROLES: RoleData[] = [
  {
    name: 'superadmin',
    nickName: 'Super Admin',
    menuConfig: JSON.stringify([
      {
        name: 'User Management',
        path: '/users',
        permissions: ['write', 'read'],
        icon: 'users',
      },
    ]),
  },
];
