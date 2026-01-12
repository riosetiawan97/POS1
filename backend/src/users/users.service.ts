import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { User } from '@prisma/client';
import * as bcrypt from 'bcrypt';

@Injectable()
export class UsersService {
    constructor(private prisma: PrismaService) { }

    async findOne(username: string): Promise<User | null> {
        return this.prisma.user.findUnique({ where: { username } });
    }

    async create(data: any): Promise<User> {
        const hashedPassword = await bcrypt.hash(data.password, 10);
        return this.prisma.user.create({ data: { ...data, password: hashedPassword } });
    }

    async findAll() {
        return this.prisma.user.findMany({
            select: { id: true, username: true, role: true }
        });
    }

    async update(id: number, data: any) {
        if (data.password) {
            data.password = await bcrypt.hash(data.password, 10);
        }
        return this.prisma.user.update({
            where: { id },
            data
        });
    }

    async remove(id: number) {
        return this.prisma.user.delete({ where: { id } });
    }
}
