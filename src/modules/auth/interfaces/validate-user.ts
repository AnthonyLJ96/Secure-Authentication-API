export interface ValidatedUser {
  id: string;
  email: string;
  name: string;
  roleId: number;
  roleName: string;
  isVerified: boolean;
}
