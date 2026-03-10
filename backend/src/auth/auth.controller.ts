import { Controller, Post, Body, UnauthorizedException } from '@nestjs/common';
import { AuthService } from './auth.service';

@Controller('auth')
export class AuthController {
    constructor(private authService: AuthService) { }

    @Post('login')
    async login(@Body() req: any) {
        const validUser = await this.authService.validateUser(req.username, req.password);
        if (!validUser) {
            throw new UnauthorizedException();
        }
        return this.authService.login(validUser);
    }

    @Post('register')
    async register(@Body() req: any) {
        return this.authService.register(req);
    }
}
