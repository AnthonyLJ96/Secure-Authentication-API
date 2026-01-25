import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { AuthService } from '../auth.service';
import { UserService } from '../../user/user.service';
import { JwtPayload } from '../interfaces/jwt-payload';
import { ValidatedUser } from '../interfaces/validate-user';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    configService: ConfigService,
    private userService: UserService,
    private authService: AuthService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.get<string>('JWT_ACCESS_SECRET', ''),
    });
  }

  async validate(payload: JwtPayload): Promise<ValidatedUser> {
    const isBlacklisted = await this.authService.isTokenBlacklisted(payload);
    if (isBlacklisted) {
      throw new UnauthorizedException('Token has been revoked');
    }
    const user = await this.userService.findByIdWithRole(payload.sub);

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    // Return user data (will be attached to req.user)
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      roleId: user.roleId,
      roleName: user.role.name,
      isVerified: user.isVerified,
    };
  }
}
