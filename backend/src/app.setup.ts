import { NestExpressApplication } from '@nestjs/platform-express';
import { join } from 'path';

/** Setup global yang sama untuk server (main.ts) dan tes e2e. */
export function configureApp(app: NestExpressApplication): void {
  app.enableCors();
  app.useStaticAssets(join(__dirname, '..', 'uploads'), {
    prefix: '/uploads/',
  });
}
