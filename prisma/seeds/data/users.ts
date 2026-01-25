export interface UserSeedData {
  email: string;
  password: string;
  name: string;
  roleId: number;
  isVerified: boolean;
}

export const DEFAULT_USERS: UserSeedData[] = [
  {
    email: 'admin@securityauth.com',
    password: 'Admin123!@#',
    name: 'System Administrator',
    roleId: 1,
    isVerified: true,
  },
];
