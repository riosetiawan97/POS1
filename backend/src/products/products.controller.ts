import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { Auth } from '../auth/auth.decorator';
import {
  CreateProductDto,
  UpdateOutletProductDto,
  UpdateProductDto,
} from './dto/product.dto';
import { ProductImagesInterceptor } from './product-images';
import { ProductsService } from './products.service';

const ProductId = () =>
  Param(
    'id',
    new ParseIntPipe({
      exceptionFactory: () => new BadRequestException('id produk tidak valid'),
    }),
  );

@Controller('products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Get()
  @Auth()
  findAll() {
    return this.productsService.findAll();
  }

  @Get(':id')
  @Auth()
  findOne(@ProductId() id: number) {
    return this.productsService.findOne(id);
  }

  @Post()
  @Auth('OWNER')
  @UseInterceptors(ProductImagesInterceptor)
  create(
    @Body() dto: CreateProductDto,
    @UploadedFiles() files?: Express.Multer.File[],
  ) {
    return this.productsService.create(dto, files);
  }

  @Patch(':id')
  @Auth('OWNER')
  @UseInterceptors(ProductImagesInterceptor)
  update(
    @ProductId() id: number,
    @Body() dto: UpdateProductDto,
    @UploadedFiles() files?: Express.Multer.File[],
  ) {
    return this.productsService.update(id, dto, files);
  }

  @Put(':id/outlet')
  @Auth('OWNER')
  updateOutlet(@ProductId() id: number, @Body() dto: UpdateOutletProductDto) {
    return this.productsService.updateOutlet(id, dto);
  }

  @Delete(':id')
  @Auth('OWNER')
  remove(@ProductId() id: number) {
    return this.productsService.remove(id);
  }
}
