import { resetDb, seedTwoBusinesses } from './helpers';

describe('helper database tes', () => {
  const original = process.env.DATABASE_URL;

  afterEach(() => {
    process.env.DATABASE_URL = original;
  });

  // Port 1: bila penjaganya bocor, koneksi gagal dan pesannya berbeda.
  it.each([
    'postgresql://u:p@127.0.0.1:1/pos1',
    'postgresql://u:p@127.0.0.1:1/pos1?schema=x_test',
    '',
  ])('menolak database yang bukan _test (%p)', async (url) => {
    process.env.DATABASE_URL = url;
    await expect(resetDb()).rejects.toThrow('berakhiran _test');
    await expect(seedTwoBusinesses()).rejects.toThrow('berakhiran _test');
  });
});
