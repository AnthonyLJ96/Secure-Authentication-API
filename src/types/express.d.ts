declare namespace Express {
  interface Request {
    user: {
      id: string;
      email: string;
      name: string;
      roleId: number;
      roleName: string;
      isVerified: boolean;
    };
  }
}
