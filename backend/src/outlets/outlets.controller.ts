import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { Auth } from '../auth/auth.decorator';
import { ParseIdPipe } from '../common/id';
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
    @Param('id', new ParseIdPipe('cabang')) id: number,
    @Body() dto: UpdateOutletDto,
  ) {
    return this.outletsService.update(id, dto);
  }
}
