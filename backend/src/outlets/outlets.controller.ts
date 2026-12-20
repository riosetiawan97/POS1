import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { Auth } from '../auth/auth.decorator';
import { CreateOutletDto, UpdateOutletDto } from './dto/outlet.dto';
import { OutletsService } from './outlets.service';

@Controller('outlets')
export class OutletsController {
  constructor(private readonly outletsService: OutletsService) {}

  @Get()
  @Auth()
  findAll() {
    return this.outletsService.findAll();
  }

  @Post()
  @Auth('OWNER')
  create(@Body() dto: CreateOutletDto) {
    return this.outletsService.create(dto);
  }

  @Patch(':id')
  @Auth('OWNER')
  update(
    @Param(
      'id',
      new ParseIntPipe({
        exceptionFactory: () =>
          new BadRequestException('id cabang tidak valid'),
      }),
    )
    id: number,
    @Body() dto: UpdateOutletDto,
  ) {
    return this.outletsService.update(id, dto);
  }
}
