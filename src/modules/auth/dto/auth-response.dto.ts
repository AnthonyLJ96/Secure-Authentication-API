export class AuthResponseDto {
  accessToken: string;
  expiresIn: number; // Time until expiration in seconds
  tokenType: string;
}

export class RefreshResponseDto {
  accessToken: string;
  expiresIn: number; // Time until expiration in seconds
  tokenType: string;
}

// Internal interface for service layer (includes new refresh token)
export interface RefreshResponseWithNewToken extends RefreshResponseDto {
  newRefreshToken: string;
}
