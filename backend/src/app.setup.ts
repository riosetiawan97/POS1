import { ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { UPLOADS_DIR } from './uploads-dir';

/** Setup global yang sama untuk server (main.ts) dan tes e2e. */
export function configureApp(app: NestExpressApplication): void {
  app.enableCors();
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.useStaticAssets(UPLOADS_DIR, {
    prefix: '/uploads/',
  });
}
