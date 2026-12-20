import { Injectable, UnauthorizedException } from '@nestjs/common';
import { UsersService } from '../users/users.service';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { JwtPayload } from './jwt.strategy';

@Injectable()
export class AuthService {
    constructor(
        private usersService: UsersService,
        private jwtService: JwtService
    ) { }

    async validateUser(username: string, pass: string): Promise<any> {
        const user = await this.usersService.findOne(username);
        if (user && await bcrypt.compare(pass, user.password)) {
            const { password, ...result } = user;
            return result;
        }
        return null;
    }

    async login(user: any) {
        const payload: JwtPayload = {
            sub: user.id,
            businessId: user.businessId,
            role: user.role,
        };
        return {
            access_token: this.jwtService.sign(payload),
            user: {
                username: user.username,
                role: user.role
            }
        };
    }

    async register(data: any) {
        // Create user with default role CASHIER and return without password
        const user = await this.usersService.create({
            ...data,
            role: 'CASHIER'
        });
        const { password, ...result } = user;
        return result;
    }
}
