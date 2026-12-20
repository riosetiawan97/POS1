import { Body, Controller, Get, Post } from '@nestjs/common';
import { Auth } from '../auth/auth.decorator';
import { CreateTransactionDto } from './dto/create-transaction.dto';
import { TransactionsService } from './transactions.service';

@Controller('transactions')
export class TransactionsController {
  constructor(private readonly transactionsService: TransactionsService) {}

  @Post()
  @Auth()
  create(@Body() dto: CreateTransactionDto) {
    return this.transactionsService.create(dto);
  }

  @Get()
  @Auth()
  findAll() {
    return this.transactionsService.findAll();
  }
}
