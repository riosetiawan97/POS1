import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ClsService } from 'nestjs-cls';

export type TenantState = {
  userId: number;
  businessId: number;
  role: 'OWNER' | 'CASHIER';
  /** Cabang aktif; null untuk owner yang belum memilih cabang / "all". */
  outletId: number | null;
};

const TENANT_KEY = 'tenant';

/** Siapa yang sedang mengakses, per request (disimpan di AsyncLocalStorage). */
@Injectable()
export class TenantContext {
  constructor(private readonly cls: ClsService) {}

  get(): TenantState {
    const state = this.cls.get<TenantState | undefined>(TENANT_KEY);
    if (!state) {
      throw new UnauthorizedException();
    }
    return state;
  }

  set(state: TenantState): void {
    this.cls.set(TENANT_KEY, state);
  }

  requireOutlet(): number {
    const { outletId } = this.get();
    if (outletId === null || !Number.isInteger(outletId)) {
      throw new BadRequestException('Pilih cabang terlebih dahulu');
    }
    return outletId;
  }
}
