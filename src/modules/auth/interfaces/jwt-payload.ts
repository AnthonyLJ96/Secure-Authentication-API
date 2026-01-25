export interface JwtPayload {
  sub: string; // user id
  email: string;
  jti: string; // JWT ID for blacklisting
  iat: number; // issued at timestamp
  exp?: number; // expiration timestamp (added automatically by JWT library)
}
