import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsObject,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

const PAYMENT_METHODS = ['CASH', 'QRIS'] as const;
const MAX_LINES = 200;
const MAX_QUANTITY = 100000;

export class TransactionLineDto {
  @IsInt({ message: 'productId harus berupa bilangan bulat' })
  productId!: number;

  @IsInt({ message: 'jumlah harus berupa bilangan bulat' })
  @Min(1, { message: 'jumlah minimal 1' })
  @Max(MAX_QUANTITY, { message: `jumlah maksimal ${MAX_QUANTITY}` })
  quantity!: number;
}

export class CreateTransactionDto {
  @IsArray({ message: 'items harus berupa daftar' })
  @ArrayMinSize(1, { message: 'minimal 1 produk' })
  @ArrayMaxSize(MAX_LINES, { message: `maksimal ${MAX_LINES} baris produk` })
  // Array di dalam array lolos dari ValidateNested tanpa diperiksa isinya.
  @IsObject({ each: true, message: 'setiap item harus berupa objek' })
  @ValidateNested({ each: true })
  @Type(() => TransactionLineDto)
  items!: TransactionLineDto[];

  @IsIn(PAYMENT_METHODS, {
    message: `metode pembayaran harus salah satu dari: ${PAYMENT_METHODS.join(', ')}`,
  })
  paymentMethod!: (typeof PAYMENT_METHODS)[number];
}
