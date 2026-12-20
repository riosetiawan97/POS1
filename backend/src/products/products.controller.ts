import { Controller, Get, Post, Body, Patch, Param, Delete, UseGuards, UseInterceptors, UploadedFiles } from '@nestjs/common';
import { ProductsService } from './products.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { FilesInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { extname } from 'path';

// Multer Config
const multerConfig = {
    storage: diskStorage({
        destination: './uploads',
        filename: (req, file, cb) => {
            const randomName = Array(32).fill(null).map(() => (Math.round(Math.random() * 16)).toString(16)).join('');
            cb(null, `${randomName}${extname(file.originalname)}`);
        }
    })
};

@Controller('products')
export class ProductsController {
    constructor(private readonly productsService: ProductsService) { }

    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('OWNER')
    @Post()
    @UseInterceptors(FilesInterceptor('files', 10, multerConfig))
    create(@Body() createProductDto: any, @UploadedFiles() files: Array<Express.Multer.File>) {
        return this.productsService.create(createProductDto, files);
    }

    @Get()
    findAll() {
        return this.productsService.findAll();
    }

    @Get(':id')
    findOne(@Param('id') id: string) {
        return this.productsService.findOne(+id);
    }

    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('OWNER')
    @Patch(':id')
    @UseInterceptors(FilesInterceptor('files', 10, multerConfig))
    update(@Param('id') id: string, @Body() updateProductDto: any, @UploadedFiles() files: Array<Express.Multer.File>) {
        return this.productsService.update(+id, updateProductDto, files);
    }

    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('OWNER')
    @Delete(':id')
    remove(@Param('id') id: string) {
        return this.productsService.remove(+id);
    }
}
