import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ClsService } from 'nestjs-cls';
import { TenantContext, TenantState } from './tenant-context';
import { TenantModule } from './tenant.module';

describe('TenantContext', () => {
  let cls: ClsService;
  let tenant: TenantContext;
  const state: TenantState = {
    userId: 1,
    businessId: 2,
    role: 'CASHIER',
    outletId: 3,
  };

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      imports: [TenantModule],
    }).compile();
    cls = module.get(ClsService);
    tenant = module.get(TenantContext);
  });

  it('mengembalikan state yang di-set', () => {
    cls.run(() => {
      tenant.set(state);
      expect(tenant.get()).toEqual(state);
      expect(tenant.requireOutlet()).toBe(3);
    });
  });

  it('melempar Unauthorized bila kosong', () => {
    expect(() => tenant.get()).toThrow(UnauthorizedException);
    cls.run(() => {
      expect(() => tenant.get()).toThrow(UnauthorizedException);
      expect(() => tenant.requireOutlet()).toThrow(UnauthorizedException);
    });
  });

  it.each([null, undefined, NaN, 1.5, '3'])(
    'requireOutlet melempar BadRequest bila outletId = %p',
    (outletId) => {
      cls.run(() => {
        tenant.set({ ...state, role: 'OWNER', outletId: outletId as number });
        expect(() => tenant.requireOutlet()).toThrow(
          new BadRequestException('Pilih cabang terlebih dahulu'),
        );
      });
    },
  );
});
